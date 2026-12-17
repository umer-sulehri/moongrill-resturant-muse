import { describe, expect, it } from 'vitest';
import { resolvePermissions, PERMISSIONS, SYSTEM_ROLES } from '@/lib/permissions/permissions';

describe('resolvePermissions', () => {
  it('grants role permissions', () => {
    expect(resolvePermissions(['orders.view'], []).has('orders.view')).toBe(true);
  });
  it('user grant adds permission', () => {
    expect(resolvePermissions([], [{ key: 'finance.view', granted: true }]).has('finance.view')).toBe(true);
  });
  it('user deny wins over role and grant', () => {
    const s = resolvePermissions(['orders.refund'], [{ key: 'orders.refund', granted: true }, { key: 'orders.refund', granted: false }]);
    expect(s.has('orders.refund')).toBe(false);
  });
  it('catalogue keys are unique and role keys exist', () => {
    expect(new Set(PERMISSIONS).size).toBe(PERMISSIONS.length);
    for (const def of Object.values(SYSTEM_ROLES)) {
      if (def.permissions !== 'ALL') for (const k of def.permissions) expect(PERMISSIONS).toContain(k);
    }
  });
});
