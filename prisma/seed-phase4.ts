// Phase 4 demo floors/tables/reservations. Fictional demo data, idempotent.
import type { PrismaClient } from '@prisma/client';

export async function seedPhase4(prisma: PrismaClient, restaurantId: string) {
  await prisma.reservationSettings.upsert({
    where: { restaurantId }, update: {},
    create: { restaurantId, noShowPolicy: 'Demo policy — tables are held for 15 minutes past the booking time.' },
  });
  let floor = await prisma.floor.findFirst({ where: { restaurantId, name: 'Ground Floor (demo)' } });
  if (!floor) floor = await prisma.floor.create({ data: { restaurantId, name: 'Ground Floor (demo)', sortOrder: 1 } });
  let family = await prisma.diningSection.findFirst({ where: { floorId: floor.id, name: 'Family Hall' } });
  if (!family) family = await prisma.diningSection.create({ data: { floorId: floor.id, name: 'Family Hall', sortOrder: 1 } });
  let terrace = await prisma.diningSection.findFirst({ where: { floorId: floor.id, name: 'Terrace' } });
  if (!terrace) terrace = await prisma.diningSection.create({ data: { floorId: floor.id, name: 'Terrace', sortOrder: 2 } });

  const tables = [
    { number: 'T1', capacity: 2, shape: 'ROUND' as const, sectionId: family.id, posX: 40, posY: 40 },
    { number: 'T2', capacity: 2, shape: 'ROUND' as const, sectionId: family.id, posX: 180, posY: 40 },
    { number: 'T3', capacity: 4, shape: 'SQUARE' as const, sectionId: family.id, posX: 320, posY: 40 },
    { number: 'T4', capacity: 4, shape: 'SQUARE' as const, sectionId: family.id, posX: 460, posY: 40 },
    { number: 'T5', capacity: 6, shape: 'RECTANGLE' as const, sectionId: family.id, posX: 180, posY: 200, width: 140 },
    { number: 'T6', capacity: 8, shape: 'RECTANGLE' as const, sectionId: family.id, posX: 420, posY: 200, width: 160 },
    { number: 'T7', capacity: 4, shape: 'ROUND' as const, sectionId: terrace.id, posX: 40, posY: 360 },
    { number: 'T8', capacity: 6, shape: 'SQUARE' as const, sectionId: terrace.id, posX: 220, posY: 360 },
  ];
  for (const t of tables) {
    await prisma.diningTable.upsert({
      where: { restaurantId_number: { restaurantId, number: t.number } }, update: {},
      create: { restaurantId, floorId: floor.id, ...t },
    });
  }
  const existing = await prisma.reservation.findFirst({ where: { restaurantId, reference: 'MG-DEMO-001' } });
  if (!existing) {
    const t3 = await prisma.diningTable.findUnique({ where: { restaurantId_number: { restaurantId, number: 'T3' } } });
    const start = new Date(); start.setDate(start.getDate() + 1); start.setHours(19, 0, 0, 0);
    const r = await prisma.reservation.create({ data: {
      restaurantId, reference: 'MG-DEMO-001', tableId: t3?.id ?? null,
      customerName: 'Demo Guest', customerPhone: '+92 300 0000000',
      guestCount: 4, startsAt: start, endsAt: new Date(start.getTime() + 90 * 60_000),
      status: 'CONFIRMED', source: 'ADMIN', specialRequests: 'Demo reservation — window seat if possible.',
    } });
    await prisma.reservationHistory.create({ data: { reservationId: r.id, toStatus: 'CONFIRMED' } });
  }
  console.log('Phase 4 demo tables + reservations seeded.');
}
