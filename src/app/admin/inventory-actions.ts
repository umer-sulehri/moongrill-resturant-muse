'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { getCurrentUser, hasPermission, type CurrentUser } from '@/lib/auth/session';
import {
  createPurchaseOrder, createStockCount, createSupplierInvoice, decideStockCount, decideWastage,
  deleteInventoryItem, deleteRecipe, deleteSupplier, receiveGoods, recordManualMovement,
  recordSupplierCreditNote, recordSupplierPayment, recordSupplierReturn, recordWastage,
  saveInventoryItem, saveInventorySettings, saveRecipe, saveSupplier, saveCountLines,
  transitionPurchaseOrder,
} from '@/server/inventory';

async function requirePerm(key: string): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=/admin/inventory');
  if (!hasPermission(user, key)) throw new Error(`Missing permission: ${key}`);
  return user;
}
const str = (fd: FormData, k: string) => { const v = String(fd.get(k) ?? '').trim(); return v || null; };
const num = (fd: FormData, k: string) => Number(fd.get(k)) || 0;
async function run(path: string, fn: () => Promise<unknown>) {
  try { await fn(); } catch (e) {
    redirect(`${path}${path.includes('?') ? '&' : '?'}error=${encodeURIComponent(e instanceof Error ? e.message : 'Action failed.')}`);
  }
  revalidatePath('/admin', 'layout');
  redirect(`${path}${path.includes('?') ? '&' : '?'}saved=1`);
}

// Inventory catalog + movements + settings
export async function inventoryItemSave(fd: FormData) {
  const user = await requirePerm('inventory.manage');
  await run('/admin/inventory', () => saveInventoryItem({
    id: str(fd, 'id') ?? undefined, code: str(fd, 'code') ?? '', name: str(fd, 'name') ?? '',
    itemType: str(fd, 'itemType') ?? 'INGREDIENT', category: str(fd, 'category') ?? 'General',
    purchaseUnit: str(fd, 'purchaseUnit') ?? 'KG', consumptionUnit: str(fd, 'consumptionUnit') ?? 'G',
    conversionFactor: num(fd, 'conversionFactor') || 1, minStock: num(fd, 'minStock'),
    reorderQuantity: num(fd, 'reorderQuantity'), preferredSupplierId: str(fd, 'preferredSupplierId'),
    expiryTracked: fd.get('expiryTracked') === 'on', isActive: fd.get('isActive') === 'on',
    openingQuantity: num(fd, 'openingQuantity') || undefined,
    openingUnitCost: num(fd, 'openingUnitCost') || undefined }, user));
}
export async function inventoryItemDelete(fd: FormData) {
  const user = await requirePerm('inventory.manage');
  await run('/admin/inventory', () => deleteInventoryItem(str(fd, 'id')!, user));
}
export async function inventoryMovementCreate(fd: FormData) {
  const user = await requirePerm('inventory.adjust');
  await run('/admin/inventory', () => recordManualMovement({
    inventoryItemId: str(fd, 'inventoryItemId') ?? '', type: str(fd, 'type') ?? 'ADJUSTMENT',
    quantity: num(fd, 'quantity'), unit: str(fd, 'unit') ?? 'G', reason: str(fd, 'reason') ?? '',
    batchCode: str(fd, 'batchCode'), expiryDate: str(fd, 'expiryDate') }, user));
}
export async function inventorySettingsSave(fd: FormData) {
  const user = await requirePerm('inventory.manage');
  await run('/admin/inventory', () => saveInventorySettings({
    stockDeductionPoint: str(fd, 'stockDeductionPoint') ?? 'PREPARING',
    wastageApprovalThreshold: num(fd, 'wastageApprovalThreshold'),
    expiryAlertDays: num(fd, 'expiryAlertDays'), wastageAlertQty: num(fd, 'wastageAlertQty') }, user));
}

// Recipes — lines entered one per line: "CODE qty UNIT [variant:Name|addon:Name]" or "sub:Recipe Name qty"
export async function recipeSave(fd: FormData) {
  const user = await requirePerm('recipes.manage');
  await run('/admin/inventory/recipes', async () => {
    const { prisma } = await import('@/lib/db/prisma');
    const [items, recipes] = await Promise.all([
      prisma.inventoryItem.findMany({ where: { restaurantId: user.restaurantId } }),
      prisma.recipe.findMany({ where: { restaurantId: user.restaurantId } })]);
    const lines = String(fd.get('lines') ?? '').split('\n').map((l) => l.trim()).filter(Boolean).map((line) => {
      const rule = line.match(/\[(variant|addon):([^\]]+)\]/i);
      const clean = line.replace(/\[[^\]]+\]/, '').trim();
      const parts = clean.split(/\s+/);
      const applies = rule ? (rule[1].toLowerCase() === 'variant'
        ? { appliesToVariant: rule[2].trim() } : { appliesToAddOn: rule[2].trim() }) : {};
      if (parts[0].toLowerCase().startsWith('sub:')) {
        const name = clean.slice(4).replace(/\s+[\d.]+$/, '').trim();
        const sub = recipes.find((r) => r.name.toLowerCase() === name.toLowerCase());
        if (!sub) throw new Error(`Sub-recipe not found: ${name}`);
        return { subRecipeId: sub.id, quantity: Number(parts[parts.length - 1]) || 1, unit: 'serving', ...applies };
      }
      const item = items.find((i) => i.code.toLowerCase() === parts[0].toLowerCase());
      if (!item) throw new Error(`Inventory code not found: ${parts[0]}`);
      return { inventoryItemId: item.id, quantity: Number(parts[1]) || 0,
        unit: (parts[2] ?? item.consumptionUnit).toUpperCase(), ...applies };
    });
    return saveRecipe({ id: str(fd, 'id') ?? undefined, menuItemId: str(fd, 'menuItemId'),
      name: str(fd, 'name') ?? '', version: num(fd, 'version') || 1,
      yieldQuantity: num(fd, 'yieldQuantity') || 1, yieldUnit: str(fd, 'yieldUnit') ?? 'serving',
      prepInstructions: str(fd, 'prepInstructions'), prepTimeMinutes: num(fd, 'prepTimeMinutes') || null,
      packagingCost: num(fd, 'packagingCost'), isActive: fd.get('isActive') === 'on', lines }, user);
  });
}
export async function recipeDelete(fd: FormData) {
  const user = await requirePerm('recipes.manage');
  await run('/admin/inventory/recipes', () => deleteRecipe(str(fd, 'id')!, user));
}

// Counts + wastage
export async function stockCountCreate(fd: FormData) {
  const user = await requirePerm('inventory.adjust');
  await run('/admin/inventory/counts', () => createStockCount(user, str(fd, 'notes') ?? undefined));
}
export async function stockCountSave(fd: FormData) {
  const user = await requirePerm('inventory.adjust');
  const counted = [...fd.entries()].filter(([k]) => k.startsWith('counted_'))
    .map(([k, v]) => ({ lineId: k.slice(8), countedQty: Number(v) }))
    .filter((c) => Number.isFinite(c.countedQty));
  await run('/admin/inventory/counts', () => saveCountLines(str(fd, 'countId')!, counted, user));
}
export async function stockCountDecide(fd: FormData) {
  const user = await requirePerm('inventory.adjust');
  await run('/admin/inventory/counts', () => decideStockCount(str(fd, 'countId')!, fd.get('approve') === '1', user));
}
export async function wastageCreate(fd: FormData) {
  const user = await requirePerm('inventory.adjust');
  await run('/admin/inventory/counts', () => recordWastage({
    inventoryItemId: str(fd, 'inventoryItemId') ?? '', quantity: num(fd, 'quantity'),
    unit: str(fd, 'unit') ?? 'G', reason: str(fd, 'reason') ?? 'OTHER',
    imagePath: str(fd, 'imagePath'), notes: str(fd, 'notes') }, user));
}
export async function wastageDecide(fd: FormData) {
  const user = await requirePerm('inventory.adjust');
  await run('/admin/inventory/counts', () => decideWastage(str(fd, 'wastageId')!, fd.get('approve') === '1', user));
}

// Suppliers + purchasing
export async function supplierSave(fd: FormData) {
  const user = await requirePerm('suppliers.manage');
  await run('/admin/purchases', () => saveSupplier({
    id: str(fd, 'id') ?? undefined, name: str(fd, 'name') ?? '', contactPerson: str(fd, 'contactPerson'),
    phone: str(fd, 'phone'), email: str(fd, 'email'), address: str(fd, 'address'),
    taxInfo: str(fd, 'taxInfo'), paymentTerms: str(fd, 'paymentTerms'), notes: str(fd, 'notes'),
    isActive: fd.get('isActive') === 'on' }, user));
}
export async function supplierDelete(fd: FormData) {
  const user = await requirePerm('suppliers.manage');
  await run('/admin/purchases', () => deleteSupplier(str(fd, 'id')!, user));
}
// PO lines one per line: "CODE qty expectedUnitCost"
export async function purchaseOrderCreate(fd: FormData) {
  const user = await requirePerm('purchases.manage');
  await run('/admin/purchases', async () => {
    const { prisma } = await import('@/lib/db/prisma');
    const items = await prisma.inventoryItem.findMany({ where: { restaurantId: user.restaurantId } });
    const lines = String(fd.get('lines') ?? '').split('\n').map((l) => l.trim()).filter(Boolean).map((line) => {
      const [code, qty, cost] = line.split(/\s+/);
      const item = items.find((i) => i.code.toLowerCase() === code.toLowerCase());
      if (!item) throw new Error(`Inventory code not found: ${code}`);
      return { inventoryItemId: item.id, quantity: Number(qty) || 0, expectedUnitCost: Number(cost) || 0 };
    });
    return createPurchaseOrder({ supplierId: str(fd, 'supplierId') ?? '',
      expectedDate: str(fd, 'expectedDate'), notes: str(fd, 'notes'), lines }, user);
  });
}
export async function purchaseOrderTransition(fd: FormData) {
  const user = await requirePerm('purchases.manage');
  await run('/admin/purchases', () => transitionPurchaseOrder(str(fd, 'poId')!, str(fd, 'to') ?? '', user));
}
export async function goodsReceiptCreate(fd: FormData) {
  const user = await requirePerm('purchases.manage');
  const lineIds = [...new Set([...fd.keys()].filter((k) => k.startsWith('accepted_')).map((k) => k.slice(9)))];
  await run('/admin/purchases', () => receiveGoods({
    purchaseOrderId: str(fd, 'purchaseOrderId') ?? '', notes: str(fd, 'notes'),
    lines: lineIds.map((id) => ({ purchaseOrderLineId: id,
      acceptedQuantity: num(fd, `accepted_${id}`), damagedQuantity: num(fd, `damaged_${id}`),
      shortQuantity: num(fd, `short_${id}`), unitCost: num(fd, `cost_${id}`),
      batchCode: str(fd, `batch_${id}`), expiryDate: str(fd, `expiry_${id}`) }))
      .filter((l) => l.acceptedQuantity > 0 || l.damagedQuantity > 0 || l.shortQuantity > 0) }, user));
}
export async function supplierInvoiceCreate(fd: FormData) {
  const user = await requirePerm('purchases.manage');
  await run('/admin/purchases', () => createSupplierInvoice({
    supplierId: str(fd, 'supplierId') ?? '', purchaseOrderId: str(fd, 'purchaseOrderId'),
    invoiceNumber: str(fd, 'invoiceNumber') ?? '', invoiceDate: str(fd, 'invoiceDate') ?? undefined,
    dueDate: str(fd, 'dueDate'), amount: num(fd, 'amount'), taxAmount: num(fd, 'taxAmount'),
    notes: str(fd, 'notes') }, user));
}
export async function supplierPaymentCreate(fd: FormData) {
  const user = await requirePerm('purchases.manage');
  await run('/admin/purchases', () => recordSupplierPayment(str(fd, 'invoiceId')!,
    { amount: num(fd, 'amount'), method: str(fd, 'method') ?? 'BANK', reference: str(fd, 'reference') ?? undefined }, user));
}
export async function supplierCreditCreate(fd: FormData) {
  const user = await requirePerm('purchases.manage');
  await run('/admin/purchases', () => recordSupplierCreditNote({
    supplierId: str(fd, 'supplierId') ?? '', invoiceId: str(fd, 'invoiceId'),
    amount: num(fd, 'amount'), reason: str(fd, 'reason') ?? undefined }, user));
}
export async function supplierReturnCreate(fd: FormData) {
  const user = await requirePerm('purchases.manage');
  await run('/admin/purchases', () => recordSupplierReturn({
    inventoryItemId: str(fd, 'inventoryItemId') ?? '', quantity: num(fd, 'quantity'),
    unit: str(fd, 'unit') ?? 'KG', supplierId: str(fd, 'supplierId') ?? '',
    invoiceId: str(fd, 'invoiceId'), creditAmount: num(fd, 'creditAmount') || undefined,
    reason: str(fd, 'reason') ?? 'Supplier return' }, user));
}
