import Link from 'next/link';
import AccountDashboard, { type AccountData } from '@/components/site/AccountDashboard';
import { getCurrentCustomer } from '@/server/customer-auth';
import { getAccount } from '@/server/customers';
import { prisma } from '@/lib/db/prisma';

export const dynamic = 'force-dynamic';
export default async function AccountPage() {
  const customer = await getCurrentCustomer();
  if (!customer) return (
    <div className="mx-auto max-w-md px-4 py-20 text-center">
      <h1 className="font-display text-4xl">My Account</h1>
      <p className="mt-4 text-quick-silver">Sign in to see orders, reservations, favourites and loyalty points.</p>
      <div className="mt-8 flex justify-center gap-3">
        <Link href="/account/login" className="rounded-full bg-gold px-6 py-3 text-sm font-semibold uppercase tracking-widest text-white">Sign In</Link>
        <Link href="/account/register" className="rounded-full border border-gold px-6 py-3 text-sm font-semibold uppercase tracking-widest text-gold">Create Account</Link>
      </div>
    </div>);
  const account = await getAccount(customer.id);
  const [restaurant, branches] = await Promise.all([
    prisma.restaurant.findUnique({ where: { id: customer.restaurantId } }),
    prisma.branch.findMany({ where: { restaurantId: customer.restaurantId, isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }], select: { id: true, name: true } }) ]);
  const c = account.customer;
  const data: AccountData = {
    currency: restaurant?.currency ?? 'PKR', branches,
    customer: { name: c.name, email: c.email, phone: c.phone, marketingOptIn: c.marketingOptIn,
      preferences: c.preferences as AccountData['customer']['preferences'],
      notificationPrefs: c.notificationPrefs as AccountData['customer']['notificationPrefs'],
      preferredBranchId: c.preferredBranchId },
    addresses: c.addresses.map((a) => ({ id: a.id, label: a.label, line1: a.line1, line2: a.line2,
      area: a.area, city: a.city, instructions: a.instructions, isDefault: a.isDefault })),
    favourites: c.favourites.map((f) => ({ id: f.id, menuItemId: f.menuItemId,
      name: f.menuItem.name, price: Number(f.menuItem.price), slug: f.menuItem.slug })),
    orders: account.orders.map((o) => ({ id: o.id, number: o.number, status: o.status,
      service: o.service, grandTotal: Number(o.grandTotal), createdAt: o.createdAt.toISOString(),
      branchName: o.branch?.name ?? null, loyaltyPointsEarned: o.loyaltyPointsEarned,
      items: o.items.map((i) => ({ name: i.nameSnapshot, quantity: i.quantity })) })),
    reservations: account.reservations.map((r) => ({ id: r.id, reference: r.reference,
      status: r.status, startsAt: r.startsAt.toISOString(), guestCount: r.guestCount,
      branchName: r.branch?.name ?? null, tableNumber: r.table?.number ?? null })),
    loyalty: { balance: account.loyalty.balance, lifetimePoints: account.loyalty.lifetimePoints,
      balanceValue: account.loyalty.balanceValue, tierName: account.loyalty.tier.name,
      nextTierName: account.loyalty.nextTier?.name ?? null,
      pointsToNext: account.loyalty.pointsToNext },
    loyaltyEntries: account.loyaltyEntries.map((e) => ({ id: e.id, type: e.type, points: e.points,
      balanceAfter: e.balanceAfter, reason: e.reason, createdAt: e.createdAt.toISOString() })),
    feedback: account.feedback.map((f) => ({ id: f.id, rating: f.rating, body: f.body,
      status: f.status, isPublished: f.isPublished, adminResponse: f.adminResponse,
      createdAt: f.createdAt.toISOString() })),
  };
  return <AccountDashboard data={data} />;
}
