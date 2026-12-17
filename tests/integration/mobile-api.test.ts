import { readFileSync } from 'fs';
import path from 'path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
function loadEnvLocal() {
  if (process.env.DATABASE_URL) return;
  try {
    for (const line of readFileSync(path.resolve(__dirname, '../../.env.local'), 'utf8').split('\n')) {
      const m = line.match(/^([A-Z_]+)=(.*)$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, '');
    }
  } catch { /* skip */ }
}
loadEnvLocal();
const hasDb = Boolean(process.env.DATABASE_URL);
/* eslint-disable @typescript-eslint/no-explicit-any */
let prisma: any; let branchesRoute: any; let menuRoute: any; let staffOrders: any;
let historyRoute: any; let adminToken = ''; let customerToken = '';
const req = (url: string, token?: string, init: RequestInit = {}) => new Request(url, {
  ...init, headers: { 'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}) } });

describe.skipIf(!hasDb)('Phase 11 mobile API (integration)', () => {
  beforeAll(async () => {
    prisma = (await import('@/lib/db/prisma')).prisma;
    branchesRoute = await import('@/app/api/v1/mobile/branches/route');
    menuRoute = await import('@/app/api/v1/mobile/menu/route');
    staffOrders = await import('@/app/api/v1/mobile/staff/orders/route');
    historyRoute = await import('@/app/api/v1/mobile/account/history/route');
    const login = await import('@/app/api/v1/auth/login/route');
    const res = await login.POST(req('http://x/api/v1/auth/login', undefined,
      { method: 'POST', body: JSON.stringify({ email: 'admin@moongrill.local',
        password: process.env.SEED_ADMIN_PASSWORD ?? 'ChangeMe123!' }) }) as never);
    adminToken = (await res.json()).token;
    const cust = await import('@/server/customer-auth');
    const email = `mobile-${Date.now()}@example.test`;
    const reg = await cust.registerCustomer({ name: 'Mobile Tester', email,
      phone: `03${Math.floor(100000000 + Math.random() * 899999999)}`, password: 'MobileTest123!' });
    customerToken = reg.token;
  });
  afterAll(async () => { await prisma?.$disconnect(); });

  it('branches endpoint returns both branches with payment config', async () => {
    const res = await branchesRoute.GET();
    const data = await res.json();
    expect(res.status).toBe(200);
    const names = data.branches.map((b: { name: string }) => b.name).join(' ');
    expect(names).toContain('Zafarwal'); expect(names).toContain('Jassar');
    expect(data.branches[0].payments).toHaveProperty('cod');
  });

  it('menu endpoint is branch-scoped and never exposes cost price', async () => {
    const branches = (await (await branchesRoute.GET()).json()).branches;
    const z = branches.find((b: { name: string }) => b.name.includes('Zafarwal'));
    const res = await menuRoute.GET(req(`http://x/api/v1/mobile/menu?branchId=${z.id}`));
    const data = await res.json();
    expect(data.items.length).toBeGreaterThan(0);
    expect(JSON.stringify(data)).not.toContain('costPrice');
    expect(data.items[0]).toHaveProperty('availability');
  });

  it('staff endpoints require Bearer auth and enforce permissions', async () => {
    expect((await staffOrders.GET(req('http://x/api/v1/mobile/staff/orders'))).status).toBe(401);
    const ok = await staffOrders.GET(req('http://x/api/v1/mobile/staff/orders', adminToken));
    expect(ok.status).toBe(200);
    expect(Array.isArray((await ok.json()).orders)).toBe(true);
  });

  it('customer history requires customer Bearer token', async () => {
    expect((await historyRoute.GET(req('http://x/api/v1/mobile/account/history'))).status).toBe(401);
    const ok = await historyRoute.GET(req('http://x/api/v1/mobile/account/history', customerToken));
    expect(ok.status).toBe(200);
    const data = await ok.json();
    expect(Array.isArray(data.orders)).toBe(true);
    expect(Array.isArray(data.favouriteIds)).toBe(true);
  });
});
