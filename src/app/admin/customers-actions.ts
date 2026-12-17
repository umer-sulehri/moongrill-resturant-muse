'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { getCurrentUser, hasPermission, type CurrentUser } from '@/lib/auth/session';
import { addCustomerNote, adminUpdateCustomer, deleteCustomerNote } from '@/server/customers';
import { expirePoints, manualAdjust, saveLoyaltySettings } from '@/server/loyalty';
import { moderateFeedback, respondToFeedback, setFeedbackPublished } from '@/server/feedback';
import { deletePromotion, savePromotion, sendNewsletterCampaign, setSubscriberActive } from '@/server/promotions';
import { retryDueNotifications, retryNotification, saveNotificationTemplate } from '@/server/notifications';

// Phase 10 admin actions (§20, §22, §25). Every action re-checks permission
// server-side; service layer enforces again (defence in depth).

async function requirePerm(key: string): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=/admin/customers');
  if (!hasPermission(user, key)) throw new Error(`Missing permission: ${key}`);
  return user;
}
const str = (fd: FormData, k: string) => { const v = String(fd.get(k) ?? '').trim(); return v || null; };
const num = (fd: FormData, k: string) => { const v = str(fd, k); return v == null ? null : Number(v); };
async function run(backTo: string, fn: () => Promise<unknown>) {
  try { await fn(); } catch (e) {
    redirect(`${backTo}?error=${encodeURIComponent(e instanceof Error ? e.message : 'Action failed.')}`);
  }
  revalidatePath('/admin', 'layout'); redirect(`${backTo}?saved=1`);
}

// Customers
export async function customerUpdate(fd: FormData) {
  const u = await requirePerm('customers.manage');
  const id = str(fd, 'customerId')!;
  await run(`/admin/customers/${id}`, () => adminUpdateCustomer({
    customerId: id, name: str(fd, 'name') ?? undefined, email: str(fd, 'email'),
    phone: str(fd, 'phone') ?? undefined,
    status: (str(fd, 'status') ?? undefined) as never,
    marketingOptIn: fd.get('marketingOptIn') === 'on' }, u));
}
export async function customerNoteAdd(fd: FormData) {
  const u = await requirePerm('customers.notes');
  const id = str(fd, 'customerId')!;
  await run(`/admin/customers/${id}`, () => addCustomerNote(id, str(fd, 'body') ?? '', u));
}
export async function customerNoteDelete(fd: FormData) {
  const u = await requirePerm('customers.notes');
  await run(`/admin/customers/${str(fd, 'customerId')}`, () => deleteCustomerNote(str(fd, 'noteId')!, u));
}
export async function loyaltyAdjust(fd: FormData) {
  const u = await requirePerm('loyalty.manage');
  const id = str(fd, 'customerId')!;
  await run(`/admin/customers/${id}`, () => manualAdjust({
    customerId: id, points: Math.trunc(num(fd, 'points') ?? 0), reason: str(fd, 'reason') ?? '' }, u));
}

// Loyalty settings
export async function loyaltySettingsSave(fd: FormData) {
  const u = await requirePerm('loyalty.manage');
  const tiers = [1, 2, 3, 4].map((i) => ({ name: str(fd, `tier${i}Name`) ?? '',
    minLifetimePoints: Math.trunc(num(fd, `tier${i}Min`) ?? 0),
    earnMultiplier: num(fd, `tier${i}Mult`) ?? 1 })).filter((t) => t.name);
  await run('/admin/loyalty', () => saveLoyaltySettings({
    isEnabled: fd.get('isEnabled') === 'on',
    earnPointsPerAmount: Math.trunc(num(fd, 'earnPointsPerAmount') ?? 1),
    earnAmountUnit: num(fd, 'earnAmountUnit') ?? 100,
    pointValue: num(fd, 'pointValue') ?? 1,
    minRedeemPoints: Math.trunc(num(fd, 'minRedeemPoints') ?? 100),
    maxRedeemPercent: num(fd, 'maxRedeemPercent') ?? 50,
    expiryDays: fd.get('neverExpires') === 'on' ? null : Math.trunc(num(fd, 'expiryDays') ?? 365),
    earnOnDiscountedTotal: fd.get('earnOnDiscountedTotal') === 'on', tiers }, u));
}
export async function loyaltyExpireRun() {
  const u = await requirePerm('loyalty.manage');
  await run('/admin/loyalty', () => expirePoints(u.restaurantId));
}

// Feedback moderation
export async function feedbackModerate(fd: FormData) {
  const u = await requirePerm('feedback.moderate');
  await run('/admin/feedback', () => moderateFeedback(str(fd, 'id')!,
    str(fd, 'to') as 'APPROVED' | 'REJECTED', u));
}
export async function feedbackPublish(fd: FormData) {
  const u = await requirePerm('feedback.moderate');
  await run('/admin/feedback', () => setFeedbackPublished(str(fd, 'id')!, fd.get('publish') === '1', u));
}
export async function feedbackRespond(fd: FormData) {
  const u = await requirePerm('feedback.moderate');
  await run('/admin/feedback', () => respondToFeedback(str(fd, 'id')!, str(fd, 'response') ?? '', u));
}

// Promotions + newsletter
export async function promotionSave(fd: FormData) {
  const u = await requirePerm('promotions.manage');
  await run('/admin/promotions', () => savePromotion({
    id: str(fd, 'id') ?? undefined, name: str(fd, 'name') ?? '',
    description: str(fd, 'description'), code: str(fd, 'code'),
    discountType: str(fd, 'discountType') ?? 'PERCENT',
    discountValue: num(fd, 'discountValue') ?? 0,
    buyQuantity: num(fd, 'buyQuantity') == null ? null : Math.trunc(num(fd, 'buyQuantity')!),
    getQuantity: num(fd, 'getQuantity') == null ? null : Math.trunc(num(fd, 'getQuantity')!),
    getDiscountPercent: num(fd, 'getDiscountPercent') ?? 100,
    menuItemId: str(fd, 'menuItemId'), categoryId: str(fd, 'categoryId'), branchId: str(fd, 'branchId'),
    startsAt: str(fd, 'startsAt') ? new Date(str(fd, 'startsAt')!) : null,
    endsAt: str(fd, 'endsAt') ? new Date(str(fd, 'endsAt')!) : null,
    minOrderAmount: num(fd, 'minOrderAmount'), maxDiscount: num(fd, 'maxDiscount'),
    usageLimit: num(fd, 'usageLimit') == null ? null : Math.trunc(num(fd, 'usageLimit')!),
    perCustomerLimit: num(fd, 'perCustomerLimit') == null ? null : Math.trunc(num(fd, 'perCustomerLimit')!),
    serviceTypes: fd.getAll('serviceTypes').map(String),
    weekdays: fd.getAll('weekdays').map((v) => Number(v)),
    timeFrom: str(fd, 'timeFrom'), timeTo: str(fd, 'timeTo'),
    bannerTitle: str(fd, 'bannerTitle'), bannerText: str(fd, 'bannerText'),
    bannerImagePath: str(fd, 'bannerImagePath'),
    showBanner: fd.get('showBanner') === 'on', isActive: fd.get('isActive') === 'on' }, u));
}
export async function promotionDelete(fd: FormData) {
  const u = await requirePerm('promotions.manage');
  await run('/admin/promotions', () => deletePromotion(str(fd, 'id')!, u));
}
export async function newsletterCampaignSend(fd: FormData) {
  const u = await requirePerm('promotions.manage');
  await run('/admin/promotions', () => sendNewsletterCampaign({
    subject: str(fd, 'subject') ?? '', body: str(fd, 'body') ?? '' }, u));
}
export async function newsletterSubscriberToggle(fd: FormData) {
  const u = await requirePerm('promotions.manage');
  await run('/admin/promotions', () => setSubscriberActive(str(fd, 'id')!, fd.get('isActive') === '1', u));
}

// Notifications
export async function notificationTemplateSave(fd: FormData) {
  const u = await requirePerm('notifications.manage');
  await run('/admin/notifications', () => saveNotificationTemplate({
    event: str(fd, 'event') ?? '', channel: str(fd, 'channel') ?? 'console',
    subject: str(fd, 'subject'), body: str(fd, 'body') ?? '',
    isEnabled: fd.get('isEnabled') === 'on' }, u));
}
export async function notificationRetry(fd: FormData) {
  const u = await requirePerm('notifications.manage');
  await run('/admin/notifications', () => retryNotification(str(fd, 'id')!, u));
}
export async function notificationRetryDue() {
  const u = await requirePerm('notifications.manage');
  await run('/admin/notifications', () => retryDueNotifications(u.restaurantId));
}
