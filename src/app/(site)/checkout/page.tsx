import CheckoutForm from '@/components/site/CheckoutForm';
import { prisma } from '@/lib/db/prisma';
import { getRestaurant } from '@/server/cms';
import { getServiceSettings } from '@/server/orders';
import { getBranch } from '@/server/branches';
import { selectedBranchCookie } from '@/server/branch-cookie';
export const metadata = { title: 'Checkout — Moon Grill', robots: { index: false } };
export default async function CheckoutPage() {
  const restaurant = await getRestaurant();
  if (!restaurant) return <div className="mx-auto max-w-3xl px-4 py-16">Restaurant not configured yet.</div>;
  const branch = await getBranch(restaurant.id, await selectedBranchCookie());
  const [settings, zones, tables] = await Promise.all([
    getServiceSettings(restaurant.id),
    prisma.deliveryZone.findMany({ where: { restaurantId: restaurant.id, isActive: true,
      ...(branch ? { OR: [{ branchId: branch.id }, { branchId: null }] } : {}) }, orderBy: { sortOrder: 'asc' } }),
    prisma.diningTable.findMany({ where: { restaurantId: restaurant.id, isActive: true,
      ...(branch ? { OR: [{ branchId: branch.id }, { branchId: null }] } : {}) }, orderBy: { number: 'asc' } }),
  ]);
  return (<div className="mx-auto max-w-6xl px-4 py-16">
    <p className="text-xs uppercase tracking-[0.4em] text-gold">{branch ? branch.name : 'Moon Grill'}</p>
    <h1 className="font-display mt-3 text-5xl">Checkout</h1>
    {branch && <p className="mt-3 text-sm text-quick-silver">
      Ordering from <strong className="text-gold">{branch.name}</strong>
      {branch.address ? ` · ${branch.address}` : ''} · {branch.status.label}.
      Use the branch button in the header to change branch.</p>}
    <div className="mt-10">
      <CheckoutForm currency={restaurant.currency}
        branch={branch ? { id: branch.id, name: branch.name, address: branch.address, phone: branch.phone,
          dineInEnabled: branch.dineInEnabled, pickupEnabled: branch.pickupEnabled,
          deliveryEnabled: branch.deliveryEnabled, prepMinutes: branch.prepMinutes,
          deliveryEstimateMinutes: branch.deliveryEstimateMinutes,
          deliveryMinOrder: Number(branch.deliveryMinOrder), deliveryFee: Number(branch.deliveryFee),
          codEnabled: branch.codEnabled, cashAtRestaurantEnabled: branch.cashAtRestaurantEnabled,
          bankTransferEnabled: branch.bankTransferEnabled, bankName: branch.bankName,
          bankAccountTitle: branch.bankAccountTitle, bankAccountNumber: branch.bankAccountNumber,
          bankIban: branch.bankIban, qrPaymentEnabled: branch.qrPaymentEnabled,
          qrImagePath: branch.qrImagePath, qrLabel: branch.qrLabel } : null}
        zones={zones.map((z) => ({ id: z.id, name: z.name, areas: z.areas, fee: Number(z.fee),
          minOrder: z.minOrder == null ? null : Number(z.minOrder), estimateMinutes: z.estimateMinutes }))}
        tables={tables.map((t) => ({ id: t.id, number: t.number, capacity: t.capacity, status: t.status }))}
        settings={{ dineInEnabled: settings.dineInEnabled, pickupEnabled: settings.pickupEnabled,
          deliveryEnabled: settings.deliveryEnabled, guestCheckoutEnabled: settings.guestCheckoutEnabled,
          pickupPrepMinutes: settings.pickupPrepMinutes, deliveryMinOrder: Number(settings.deliveryMinOrder),
          pickupInstructions: settings.pickupInstructions, deliveryInstructions: settings.deliveryInstructions,
          paymentMode: settings.paymentMode }} />
    </div>
  </div>);
}
