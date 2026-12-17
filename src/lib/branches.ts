// Branch ordering pure helpers: open status, nearest branch, payment options.
export type BranchHours = { dayOfWeek: number; opensAt: string; closesAt: string; isClosed: boolean };
export type BranchLike = { isActive: boolean; isAcceptingOrders: boolean;
  dineInEnabled: boolean; pickupEnabled: boolean; deliveryEnabled: boolean;
  codEnabled: boolean; cashAtRestaurantEnabled: boolean; bankTransferEnabled: boolean; qrPaymentEnabled: boolean };
export type BranchStatus = { open: boolean; accepting: boolean; label: string };

const toMin = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + (m || 0); };
export function branchStatus(branch: BranchLike, hours: BranchHours[], now = new Date()): BranchStatus {
  if (!branch.isActive) return { open: false, accepting: false, label: 'Temporarily unavailable' };
  let open = true;
  if (hours.length) {
    const mins = now.getHours() * 60 + now.getMinutes();
    const today = hours.find((h) => h.dayOfWeek === now.getDay());
    const yesterday = hours.find((h) => h.dayOfWeek === (now.getDay() + 6) % 7);
    const inWindow = (h: BranchHours | undefined, dayOffset: number) => {
      if (!h || h.isClosed) return false;
      const o = toMin(h.opensAt); let c = toMin(h.closesAt); if (c <= o) c += 1440;
      const m = mins + dayOffset * 1440;
      return m >= o && m < c;
    };
    open = inWindow(today, 0) || inWindow(yesterday, 1);
  }
  if (!open) return { open: false, accepting: false, label: 'Closed now' };
  if (!branch.isAcceptingOrders) return { open: true, accepting: false, label: 'Open · not accepting online orders' };
  return { open: true, accepting: true, label: 'Open · accepting orders' };
}
export function haversineKm(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const R = 6371; const dLat = ((bLat - aLat) * Math.PI) / 180; const dLng = ((bLng - aLng) * Math.PI) / 180;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos((aLat * Math.PI) / 180) * Math.cos((bLat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x)) * 10) / 10;
}
export function nearestBranch<T extends { latitude: number | null; longitude: number | null }>(
  branches: T[], lat: number, lng: number): (T & { distanceKm: number }) | null {
  const withCoords = branches.filter((b) => b.latitude != null && b.longitude != null)
    .map((b) => ({ ...b, distanceKm: haversineKm(lat, lng, b.latitude!, b.longitude!) }))
    .sort((a, b) => a.distanceKm - b.distanceKm);
  return withCoords[0] ?? null;
}
export type PaymentChoice = 'COD' | 'CASH_AT_RESTAURANT' | 'BANK_TRANSFER' | 'QR';
export function paymentOptions(branch: Pick<BranchLike, 'codEnabled' | 'cashAtRestaurantEnabled' | 'bankTransferEnabled' | 'qrPaymentEnabled'>, service: 'DINE_IN' | 'PICKUP' | 'DELIVERY'):
  { key: PaymentChoice; label: string; needsReceipt: boolean }[] {
  const out: { key: PaymentChoice; label: string; needsReceipt: boolean }[] = [];
  if (service === 'DELIVERY' && branch.codEnabled) out.push({ key: 'COD', label: 'Cash on delivery', needsReceipt: false });
  if (service !== 'DELIVERY' && branch.cashAtRestaurantEnabled) out.push({ key: 'CASH_AT_RESTAURANT', label: 'Cash at restaurant', needsReceipt: false });
  if (branch.bankTransferEnabled) out.push({ key: 'BANK_TRANSFER', label: 'Bank transfer', needsReceipt: true });
  if (branch.qrPaymentEnabled) out.push({ key: 'QR', label: 'QR payment', needsReceipt: true });
  return out;
}
export const RECEIPT_MIME = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
export function validateReceiptFile(mime: string, sizeBytes: number): string | null {
  if (!RECEIPT_MIME.includes(mime)) return 'Receipt must be a JPG, PNG, WebP image or PDF.';
  if (sizeBytes <= 0) return 'Receipt file is empty.';
  if (sizeBytes > 5 * 1024 * 1024) return 'Receipt must be 5 MB or smaller.';
  return null;
}
