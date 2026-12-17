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

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let svc: any; let prisma: any; const created: string[] = [];

describe.skipIf(!hasDb)('Phase 4 reservations (integration)', () => {
  beforeAll(async () => {
    svc = await import('@/server/reservations');
    prisma = (await import('@/lib/db/prisma')).prisma;
  });
  afterAll(async () => {
    if (prisma) {
      await prisma.reservation.deleteMany({ where: { id: { in: created } } });
      await prisma.$disconnect();
    }
  });

  it('creates a booking, prevents double-booking the same table, allows another table', async () => {
    const start = new Date(); start.setDate(start.getDate() + 3); start.setHours(19, 0, 0, 0);
    const t1 = await prisma.diningTable.findFirst({ where: { number: 'T1' } });
    const a = await svc.createReservation({ customerName: 'Vitest Guest', customerPhone: '+92 300 1111111',
      guestCount: 2, startsAt: start, tableId: t1.id, source: 'ADMIN' });
    created.push(a.id);
    expect(a.reference).toMatch(/^MG-/);
    expect(a.table.number).toBe('T1');
    await expect(svc.createReservation({ customerName: 'Vitest Other', customerPhone: '+92 300 2222222',
      guestCount: 2, startsAt: start, tableId: t1.id, source: 'ADMIN' })).rejects.toThrow(/no longer available/);
    const b = await svc.createReservation({ customerName: 'Vitest Other', customerPhone: '+92 300 2222222',
      guestCount: 2, startsAt: start, source: 'ADMIN' });
    created.push(b.id);
    expect(b.tableId).not.toBe(t1.id);
    const log = await prisma.notificationLog.findFirst({ where: { reservationId: a.id } });
    expect(log?.status).toBe('LOGGED');
  });

  it('status workflow seats and completes with session + cleaning', async () => {
    const start = new Date(); start.setDate(start.getDate() + 4); start.setHours(20, 0, 0, 0);
    const r = await svc.createReservation({ customerName: 'Vitest Flow', customerPhone: '+92 300 3333333',
      guestCount: 4, startsAt: start, source: 'ADMIN' });
    created.push(r.id);
    await expect(svc.transitionReservation(r.id, 'COMPLETED')).rejects.toThrow(/Cannot move/);
    await svc.transitionReservation(r.id, 'ARRIVED');
    await svc.transitionReservation(r.id, 'SEATED');
    const table = await prisma.diningTable.findUnique({ where: { id: r.tableId } });
    expect(table.status).toBe('SEATED');
    await svc.transitionReservation(r.id, 'COMPLETED');
    const after = await prisma.diningTable.findUnique({ where: { id: r.tableId } });
    expect(after.status).toBe('CLEANING');
    await prisma.diningTable.update({ where: { id: r.tableId }, data: { status: 'AVAILABLE' } });
    const history = await prisma.reservationHistory.findMany({ where: { reservationId: r.id } });
    expect(history.length).toBeGreaterThanOrEqual(4);
  });
});
