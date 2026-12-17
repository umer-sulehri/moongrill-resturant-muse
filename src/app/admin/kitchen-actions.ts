'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { getCurrentUser, hasPermission, type CurrentUser } from '@/lib/auth/session';
import { deleteStation, saveKitchenSettings, saveStation, setTicketPriority,
  transitionKitchenItem, transitionKitchenTicket } from '@/server/kitchen';
import type { KitchenStatusKey } from '@/lib/kitchen';

async function requireKitchen(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=/admin/kitchen');
  if (!hasPermission(user, 'kitchen.manage')) throw new Error('Missing permission: kitchen.manage');
  return user;
}
const str = (fd: FormData, k: string) => { const v = String(fd.get(k) ?? '').trim(); return v || null; };
function back(fd: FormData): string {
  const station = str(fd, 'station');
  return station ? `/admin/kitchen?station=${encodeURIComponent(station)}` : '/admin/kitchen';
}
async function run(path: string, fn: () => Promise<unknown>) {
  try { await fn(); } catch (e) {
    redirect(`${path}${path.includes('?') ? '&' : '?'}error=${encodeURIComponent(e instanceof Error ? e.message : 'Action failed.')}`);
  }
  revalidatePath('/admin', 'layout');
  redirect(`${path}${path.includes('?') ? '&' : '?'}saved=1`);
}

export async function kitchenItemTransition(fd: FormData) {
  const user = await requireKitchen();
  await run(back(fd), () => transitionKitchenItem(str(fd, 'itemId')!, str(fd, 'to') as KitchenStatusKey, user));
}
export async function kitchenTicketTransition(fd: FormData) {
  const user = await requireKitchen();
  await run(back(fd), () => transitionKitchenTicket(str(fd, 'ticketId')!, str(fd, 'to') as KitchenStatusKey, user));
}
export async function kitchenTicketRush(fd: FormData) {
  const user = await requireKitchen();
  await run(back(fd), () => setTicketPriority(str(fd, 'ticketId')!, str(fd, 'rush') === '1', user));
}
export async function kitchenStationSave(fd: FormData) {
  const user = await requireKitchen();
  await run('/admin/kitchen/stations', () => saveStation({
    id: str(fd, 'id') ?? undefined, name: str(fd, 'name') ?? '', color: str(fd, 'color'),
    isActive: fd.get('isActive') === 'on', sortOrder: Number(fd.get('sortOrder')) || 0 }, user));
}
export async function kitchenStationDelete(fd: FormData) {
  const user = await requireKitchen();
  await run('/admin/kitchen/stations', () => deleteStation(str(fd, 'id')!, user));
}
export async function kitchenSettingsSave(fd: FormData) {
  const user = await requireKitchen();
  await run('/admin/kitchen/stations', () => saveKitchenSettings({
    defaultPrepMinutes: Number(fd.get('defaultPrepMinutes')) || 20,
    warningPercent: Number(fd.get('warningPercent')) || 75,
    soundEnabled: fd.get('soundEnabled') === 'on', notifyOnReady: fd.get('notifyOnReady') === 'on' }, user));
}
