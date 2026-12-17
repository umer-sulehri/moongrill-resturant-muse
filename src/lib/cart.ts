'use client';
// Browser cart (Phase 5). Prices shown are estimates — server revalidates at checkout (§6.4).
export type CartLine = {
  key: string; menuItemId: string; name: string; imagePath?: string | null;
  quantity: number; variantId?: string | null; variantName?: string | null;
  addOnIds: string[]; addOnNames: string[]; notes?: string; unitEstimate: number;
};
const KEY = 'mg_cart_v1';
export function loadCart(): CartLine[] {
  try { return JSON.parse(localStorage.getItem(KEY) ?? '[]') as CartLine[]; } catch { return []; }
}
export function saveCart(lines: CartLine[]) {
  localStorage.setItem(KEY, JSON.stringify(lines));
  window.dispatchEvent(new Event('mg-cart'));
}
export function addToCart(line: Omit<CartLine, 'key'>) {
  const key = [line.menuItemId, line.variantId ?? '', [...line.addOnIds].sort().join(','), line.notes ?? ''].join('|');
  const lines = loadCart();
  const existing = lines.find((l) => l.key === key);
  if (existing) existing.quantity = Math.min(50, existing.quantity + line.quantity);
  else lines.push({ ...line, key });
  saveCart(lines);
}
export const cartCount = () => loadCart().reduce((s, l) => s + l.quantity, 0);
const BRANCH_KEY = 'mg_cart_branch';
export const cartBranchId = () => { try { return localStorage.getItem(BRANCH_KEY); } catch { return null; } };
export function setCartBranch(id: string) { try { localStorage.setItem(BRANCH_KEY, id); } catch { /* ignore */ } }
export function clearCart() { saveCart([]); }
