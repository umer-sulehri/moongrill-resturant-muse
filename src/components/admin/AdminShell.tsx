'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';

// Navigation mirrors project.md modules; items appear only with the matching permission.
// Website CMS + Menu are live (Phase 2); later modules are listed as upcoming (disabled) rather than dead links.
const NAV: { label: string; href?: string; permission: string }[] = [
  { label: 'Dashboard', href: '/admin/dashboard', permission: 'dashboard.view' },
  { label: 'Website CMS', href: '/admin/website', permission: 'website.view' },
  { label: 'Homepage Content', href: '/admin/website/content', permission: 'website.view' },
  { label: 'Menu', href: '/admin/menu', permission: 'menu.view' },
  { label: 'Branches', href: '/admin/branches', permission: 'branches.view' },
  { label: 'Orders', href: '/admin/orders', permission: 'orders.view' },
  { label: 'POS', href: '/admin/pos', permission: 'pos.view' },
  { label: 'Kitchen', href: '/admin/kitchen', permission: 'kitchen.view' },
  { label: 'Tables', href: '/admin/tables', permission: 'tables.view' },
  { label: 'Reservations', href: '/admin/reservations', permission: 'reservations.view' },
  { label: 'Inventory', href: '/admin/inventory', permission: 'inventory.view' },
  { label: 'Recipes', href: '/admin/inventory/recipes', permission: 'recipes.view' },
  { label: 'Counts & Wastage', href: '/admin/inventory/counts', permission: 'inventory.view' },
  { label: 'Purchases', href: '/admin/purchases', permission: 'purchases.view' },
  { label: 'Employees', href: '/admin/employees', permission: 'employees.view' },
  { label: 'Attendance', href: '/admin/employees/attendance', permission: 'attendance.view' },
  { label: 'Leave', href: '/admin/employees/leave', permission: 'leave.view' },
  { label: 'Payroll', href: '/admin/employees/payroll', permission: 'payroll.view' },
  { label: 'Finance', href: '/admin/finance', permission: 'finance.view' },
  { label: 'Customers', href: '/admin/customers', permission: 'customers.view' },
  { label: 'Loyalty', href: '/admin/loyalty', permission: 'loyalty.view' },
  { label: 'Feedback', href: '/admin/feedback', permission: 'feedback.view' },
  { label: 'Promotions', href: '/admin/promotions', permission: 'promotions.view' },
  { label: 'Notifications', href: '/admin/notifications', permission: 'notifications.view' },
  { label: 'Reports', href: '/admin/reports', permission: 'reports.view' },
  { label: 'Settings', href: '/admin/settings', permission: 'settings.manage' },
];

export default function AdminShell({ userName, roles, permissions, children }: { userName: string; roles: string[]; permissions: string[]; children: React.ReactNode }) {
  const pathname = usePathname(); const router = useRouter();
  async function logout() { await fetch('/api/v1/auth/logout', { method: 'POST' }); router.push('/login'); router.refresh(); }
  return (
    <div className="flex min-h-screen bg-[#fffbf5] text-neutral-900">
      <aside className="hidden w-60 shrink-0 flex-col bg-white text-neutral-900 border-r border-orange-100 md:flex">
        <div className="px-5 py-5 border-b border-orange-100">
          <p className="tracking-[0.25em] text-gold uppercase text-xs">Moon Grill</p>
          <p className="font-display text-xl mt-1">Admin</p>
        </div>
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {NAV.filter((i) => permissions.includes(i.permission)).map((i) =>
            i.href ? (
              <Link key={i.label} href={i.href} className={`block rounded-full px-4 py-2.5 text-sm ${pathname.startsWith(i.href) ? 'bg-gold text-white font-medium' : 'hover:bg-orange-50'}`}>{i.label}</Link>
            ) : (
              <span key={i.label} className="flex items-center justify-between rounded px-3 py-2 text-sm text-neutral-400" title="Coming in a later phase">{i.label}<span className="text-[10px] uppercase tracking-wide">Soon</span></span>
            ))}
        </nav>
        <div className="border-t border-orange-100 px-5 py-4 text-sm">
          <p className="font-medium">{userName}</p>
          <p className="text-neutral-500 text-xs">{roles.join(', ')}</p>
          <button onClick={logout} className="mt-3 rounded-full border border-orange-200 px-4 py-2 text-xs font-semibold hover:bg-orange-50">Sign out</button>
        </div>
      </aside>
      <main className="min-w-0 flex-1 p-6 md:p-8">
        <nav aria-label="Admin" className="mb-6 flex flex-wrap gap-2 md:hidden">
          {NAV.filter((i) => permissions.includes(i.permission) && i.href).map((i) => (
            <Link key={i.label} href={i.href!} className={`rounded border px-3 py-1.5 text-sm ${pathname.startsWith(i.href!) ? 'border-gold bg-gold text-white' : 'border-neutral-300 bg-white'}`}>{i.label}</Link>
          ))}
          <button onClick={logout} className="rounded border border-neutral-300 bg-white px-3 py-1.5 text-sm">Sign out</button>
        </nav>
        {children}
      </main>
    </div>
  );
}
