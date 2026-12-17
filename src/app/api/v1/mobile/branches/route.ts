import { NextResponse } from 'next/server';
import { getRestaurant } from '@/server/cms';
import { listPublicBranches } from '@/server/branches';
import { jsonErr, num } from '../_helpers';
export async function GET() {
  try {
    const r = await getRestaurant();
    if (!r) return NextResponse.json({ branches: [], currency: 'PKR' });
    const branches = await listPublicBranches(r.id);
    return NextResponse.json({ currency: r.currency, restaurant: { name: r.name },
      branches: branches.map((b) => ({ id: b.id, name: b.name, address: b.address, city: b.city,
        phone: b.phone, isMain: b.isMain, status: b.status, isAcceptingOrders: b.isAcceptingOrders,
        dineInEnabled: b.dineInEnabled, pickupEnabled: b.pickupEnabled, deliveryEnabled: b.deliveryEnabled,
        deliveryFee: num(b.deliveryFee), deliveryMinOrder: num(b.deliveryMinOrder),
        deliveryEstimateMinutes: b.deliveryEstimateMinutes, prepMinutes: b.prepMinutes,
        latitude: b.latitude, longitude: b.longitude,
        payments: { cod: b.codEnabled, cashAtRestaurant: b.cashAtRestaurantEnabled,
          bankTransfer: b.bankTransferEnabled, qr: b.qrPaymentEnabled,
          bankName: b.bankName, bankAccountTitle: b.bankAccountTitle,
          bankAccountNumber: b.bankAccountNumber, bankIban: b.bankIban, qrImagePath: b.qrImagePath, qrLabel: b.qrLabel },
        openingHours: b.openingHours, deliveryZones: b.deliveryZones.map((z) => ({ ...z, fee: num(z.fee), minOrder: num(z.minOrder) })) })) });
  } catch (e) { return jsonErr(e, 'Could not load branches.'); }
}
