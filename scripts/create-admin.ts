// Production bootstrap: creates the restaurant, system roles/permissions and
// ONE Super Admin from environment variables. No demo data is seeded.
// Usage (against production DB, DIRECT_URL set):
//   ADMIN_EMAIL=you@example.com ADMIN_PASSWORD='strong-password' npm run admin:create
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { PERMISSIONS, SYSTEM_ROLES } from '../src/lib/permissions/permissions';

const prisma = new PrismaClient();

async function main() {
  const email = (process.env.ADMIN_EMAIL ?? '').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD ?? '';
  if (!email.includes('@')) throw new Error('Set ADMIN_EMAIL to a valid email.');
  if (password.length < 12 || password === 'ChangeMe123!') {
    throw new Error('Set ADMIN_PASSWORD to a strong password (12+ characters).');
  }
  const restaurant = await prisma.restaurant.upsert({
    where: { slug: 'moon-grill' },
    update: {},
    create: { name: 'Moon Grill', slug: 'moon-grill', currency: 'PKR', timezone: 'Asia/Karachi' },
  });
  for (const key of PERMISSIONS) {
    await prisma.permission.upsert({ where: { key }, update: {}, create: { key, module: key.split('.')[0] } });
  }
  const byKey = new Map((await prisma.permission.findMany()).map((p) => [p.key, p.id]));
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
  const passwordHash = await bcrypt.hash(password, 12);
  const admin = await prisma.user.upsert({
    where: { restaurantId_email: { restaurantId: restaurant.id, email } },
    update: { passwordHash, status: 'ACTIVE' },
    create: {
      restaurantId: restaurant.id, email, passwordHash,
      firstName: process.env.ADMIN_FIRST_NAME ?? 'Super', lastName: process.env.ADMIN_LAST_NAME ?? 'Admin',
    },
  });
  const superAdmin = await prisma.role.findUniqueOrThrow({
    where: { restaurantId_slug: { restaurantId: restaurant.id, slug: 'super-admin' } },
  });
  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: admin.id, roleId: superAdmin.id } },
    update: {}, create: { userId: admin.id, roleId: superAdmin.id },
  });
  console.log(`Super Admin ready: ${email}. Now add real branches/menu in Admin. Do not run the demo seed in production.`);
}
main().finally(() => prisma.$disconnect());
