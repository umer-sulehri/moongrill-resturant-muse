import { prisma } from '@/lib/db/prisma';
import { getCurrentUser, hasPermission } from '@/lib/auth/session';

// Real database-driven counts only (no fake KPIs). Sales/order metrics arrive with Phase 5.
export default async function DashboardPage() {
  const user = await getCurrentUser();
  const [users, roles, permissions, branches, auditCount] = await Promise.all([
    prisma.user.count(), prisma.role.count(), prisma.permission.count(), prisma.branch.count(), prisma.auditLog.count(),
  ]);
  const cards = [
    { label: 'Staff users', value: users }, { label: 'Roles', value: roles },
    { label: 'Permissions', value: permissions }, { label: 'Branches', value: branches },
    { label: 'Audit events', value: auditCount },
  ];
  return (
    <div>
      <h1 className="text-2xl font-semibold">Dashboard</h1>
      <p className="text-neutral-500 mt-1">Welcome, {user?.firstName}. Phase 1 foundation — operational modules unlock phase by phase.</p>
      <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-5">
        {cards.map((c) => (
          <div key={c.label} className="rounded-xl bg-white p-5 shadow-sm border border-neutral-200">
            <p className="text-3xl font-semibold">{c.value}</p>
            <p className="text-sm text-neutral-500 mt-1">{c.label}</p>
          </div>
        ))}
      </div>
      {user && !hasPermission(user, 'settings.manage') && <p className="mt-6 text-sm text-neutral-500">Your role has limited access; contact the owner for additional permissions.</p>}
    </div>
  );
}
