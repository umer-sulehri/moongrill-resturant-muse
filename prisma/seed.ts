// Development seed — fictional demo data only. Safe to rerun (upserts). Never run in production.
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { PERMISSIONS, SYSTEM_ROLES } from '../src/lib/permissions/permissions';
import { seedPhase2 } from './seed-phase2';
import { seedPhase4 } from './seed-phase4';
import { seedPhase5 } from './seed-phase5';
import { seedPhase6 } from './seed-phase6';
import { seedPhase7 } from './seed-phase7';
import { seedPhase8 } from './seed-phase8';
import { seedPhase9 } from './seed-phase9';
import { seedBranchOrdering } from './seed-branch-ordering';
import { seedPhase10 } from './seed-phase10';

const prisma = new PrismaClient();

async function main() {
  if (process.env.NODE_ENV === 'production') throw new Error('Refusing to seed in production.');
  const restaurant = await prisma.restaurant.upsert({
    where: { slug: 'moon-grill' },
    update: {},
    create: { name: 'Moon Grill', slug: 'moon-grill', currency: 'PKR', timezone: 'Asia/Karachi' },
  });
  const existingBranch = await prisma.branch.findFirst({ where: { restaurantId: restaurant.id, isMain: true } });
  if (!existingBranch) await prisma.branch.create({ data: { restaurantId: restaurant.id, name: 'Main Branch (demo)', isMain: true } });
  await prisma.restaurantSetting.upsert({
    where: { restaurantId_key: { restaurantId: restaurant.id, key: 'services' } },
    update: {}, create: { restaurantId: restaurant.id, key: 'services', value: { dineIn: true, pickup: true, delivery: true } },
  });

  for (const key of PERMISSIONS) {
    await prisma.permission.upsert({ where: { key }, update: {}, create: { key, module: key.split('.')[0] } });
  }
  const allPermissions = await prisma.permission.findMany();
  const byKey = new Map(allPermissions.map((p) => [p.key, p.id]));

  for (const [slug, def] of Object.entries(SYSTEM_ROLES)) {
    const role = await prisma.role.upsert({
      where: { restaurantId_slug: { restaurantId: restaurant.id, slug } },
      update: { name: def.name },
      create: { restaurantId: restaurant.id, slug, name: def.name, isSystem: true },
    });
    const keys = def.permissions === 'ALL' ? [...PERMISSIONS] : def.permissions;
    await prisma.rolePermission.deleteMany({ where: { roleId: role.id } });
    await prisma.rolePermission.createMany({ data: keys.map((k) => ({ roleId: role.id, permissionId: byKey.get(k)! })) });
  }

  const email = (process.env.SEED_ADMIN_EMAIL ?? 'admin@moongrill.local').toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD ?? 'ChangeMe123!';
  const passwordHash = await bcrypt.hash(password, 12);
  const admin = await prisma.user.upsert({
    where: { restaurantId_email: { restaurantId: restaurant.id, email } },
    update: { passwordHash, status: 'ACTIVE' },
    create: { restaurantId: restaurant.id, email, passwordHash, firstName: 'Super', lastName: 'Admin' },
  });
  const superAdmin = await prisma.role.findUniqueOrThrow({ where: { restaurantId_slug: { restaurantId: restaurant.id, slug: 'super-admin' } } });
  await prisma.userRole.upsert({ where: { userId_roleId: { userId: admin.id, roleId: superAdmin.id } }, update: {}, create: { userId: admin.id, roleId: superAdmin.id } });
  await seedPhase2(prisma, restaurant.id);
  await seedPhase4(prisma, restaurant.id);
  await seedPhase5(prisma, restaurant.id);
  await seedPhase6(prisma, restaurant.id);
  await seedPhase7(prisma, restaurant.id);
  await seedPhase8(prisma, restaurant.id);
  await seedPhase9(prisma, restaurant.id);
  await seedBranchOrdering(prisma, restaurant.id);
  await seedPhase10(prisma, restaurant.id);
  console.log(`Seed complete. Dev admin: ${email} (password from SEED_ADMIN_PASSWORD).`);
}
main().finally(() => prisma.$disconnect());
