// Granular permission catalogue (project.md §5.2). Keys are stable API contracts.
export const PERMISSIONS = [
  'dashboard.view','website.view','website.publish','menu.view','menu.manage',
  'orders.view','orders.create','orders.update','orders.cancel','orders.refund','orders.apply_discount',
  'pos.view','register.view','register.manage','kitchen.view','kitchen.manage','tables.view','tables.manage',
  'reservations.view','reservations.manage','inventory.view','inventory.manage','inventory.adjust',
  'recipes.view','recipes.manage','suppliers.view','suppliers.manage',
  'purchases.view','purchases.manage','employees.view','employees.manage','attendance.view','attendance.manage','leave.view','leave.manage','payroll.view','payroll.manage',
  'finance.view','finance.manage','customers.view','customers.manage','customers.notes',
  'loyalty.view','loyalty.manage','feedback.view','feedback.moderate',
  'promotions.view','promotions.manage','notifications.view','notifications.manage',
  'reports.view','branches.view','branches.manage','settings.manage','users.manage','roles.manage',
] as const;
export type PermissionKey = (typeof PERMISSIONS)[number];

export const SYSTEM_ROLES: Record<string, { name: string; permissions: PermissionKey[] | 'ALL' }> = {
  'super-admin': { name: 'Super Admin', permissions: 'ALL' },
  owner: { name: 'Owner', permissions: 'ALL' },
  'restaurant-manager': { name: 'Restaurant Manager', permissions: ['dashboard.view','website.view','menu.view','menu.manage','orders.view','orders.create','orders.update','orders.cancel','orders.apply_discount','pos.view','register.view','register.manage','kitchen.view','kitchen.manage','tables.view','tables.manage','reservations.view','reservations.manage','inventory.view','inventory.manage','inventory.adjust','recipes.view','recipes.manage','suppliers.view','suppliers.manage','purchases.view','purchases.manage','employees.view','attendance.view','leave.view','customers.view','customers.manage','customers.notes','loyalty.view','loyalty.manage','feedback.view','feedback.moderate','promotions.view','promotions.manage','notifications.view','notifications.manage','reports.view'] },
  'branch-manager': { name: 'Branch Manager', permissions: ['dashboard.view','menu.view','menu.manage','orders.view','orders.create','orders.update','orders.cancel','orders.apply_discount','pos.view','register.view','register.manage','kitchen.view','kitchen.manage','tables.view','tables.manage','reservations.view','reservations.manage','inventory.view','customers.view','customers.manage','loyalty.view','feedback.view','promotions.view','notifications.view','reports.view','branches.view'] },
  cashier: { name: 'Cashier', permissions: ['dashboard.view','orders.view','orders.create','orders.update','orders.cancel','orders.apply_discount','pos.view','register.view','register.manage','tables.view','reservations.view','customers.view','loyalty.view'] },
  waiter: { name: 'Waiter', permissions: ['dashboard.view','orders.view','orders.create','tables.view','tables.manage','kitchen.view'] },
  chef: { name: 'Chef / Kitchen Staff', permissions: ['kitchen.view','kitchen.manage','menu.view','inventory.view','recipes.view'] },
  'inventory-manager': { name: 'Inventory Manager', permissions: ['dashboard.view','inventory.view','inventory.manage','inventory.adjust','recipes.view','recipes.manage','suppliers.view','suppliers.manage','purchases.view','purchases.manage'] },
  'hr-manager': { name: 'HR Manager', permissions: ['dashboard.view','employees.view','employees.manage','attendance.view','attendance.manage','leave.view','leave.manage','payroll.view','payroll.manage'] },
  accountant: { name: 'Accountant', permissions: ['dashboard.view','finance.view','finance.manage','reports.view','orders.view','purchases.view','suppliers.view','payroll.view','loyalty.view','promotions.view'] },
  'delivery-staff': { name: 'Delivery Staff', permissions: ['orders.view'] },
  customer: { name: 'Customer', permissions: [] },
};

/** Resolve effective permissions: role grants + user grants, minus user denies (deny wins). */
export function resolvePermissions(rolePermissions: string[], overrides: { key: string; granted: boolean }[]): Set<string> {
  const set = new Set(rolePermissions);
  for (const o of overrides) { if (o.granted) set.add(o.key); }
  for (const o of overrides) { if (!o.granted) set.delete(o.key); }
  return set;
}
