import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { getLoyaltySettings, loyaltySummary } from '@/server/loyalty';
import { publicCustomer, requireCustomer } from '../_helpers';
export async function GET(req: Request) {
  const { customer, response } = await requireCustomer(req);
  if (!customer) return response;
  const [addresses, settings] = await Promise.all([
    prisma.customerAddress.findMany({ where: { customerId: customer.id },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }] }),
    getLoyaltySettings(customer.restaurantId) ]);
  return NextResponse.json({ customer: { ...publicCustomer(customer),
    preferences: customer.preferences, notificationPrefs: customer.notificationPrefs,
    preferredBranchId: customer.preferredBranchId },
    addresses, loyalty: loyaltySummary(customer, settings),
    loyaltySettings: { isEnabled: settings.isEnabled, minRedeemPoints: settings.minRedeemPoints,
      pointValue: Number(settings.pointValue), maxRedeemPercent: Number(settings.maxRedeemPercent) } });
}
