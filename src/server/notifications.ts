import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { canRetry, eventDef, NOTIFICATION_CHANNELS, NOTIFICATION_EVENTS,
  renderTemplate, retryDelayMs } from '@/lib/notifications';
import type { CurrentUser } from '@/lib/auth/session';

// Notification service (project.md §25). Local provider is "console": every
// message is written to the server log + notification_logs and honestly
// reported as LOGGED — no email/WhatsApp/push is really sent until a real
// provider is configured. Delivery is idempotent per idempotencyKey+channel,
// with bounded exponential-backoff retries for transient failures.

const audit = (actorId: string | null, action: string, entityId: string, metadata?: object) =>
  prisma.auditLog.create({ data: { actorId, action, entityType: 'notification', entityId, metadata } }).catch(() => {});

function requirePerm(actor: CurrentUser, key: string) {
  if (!actor.permissions.has(key)) throw new Error(`Missing permission: ${key}`);
}

/** Seed default templates for every event/channel (console on, others off). Idempotent. */
export async function ensureNotificationTemplates(restaurantId: string) {
  const existing = await prisma.notificationTemplate.findMany({ where: { restaurantId },
    select: { event: true, channel: true } });
  const have = new Set(existing.map((t) => `${t.event}|${t.channel}`));
  const rows = NOTIFICATION_EVENTS.flatMap((e) => NOTIFICATION_CHANNELS
    .filter((channel) => !have.has(`${e.event}|${channel}`))
    .map((channel) => ({ restaurantId, event: e.event, channel,
      subject: e.defaultSubject, body: e.defaultBody, isEnabled: channel === 'console' })));
  if (rows.length) await prisma.notificationTemplate.createMany({ data: rows, skipDuplicates: true });
  return prisma.notificationTemplate.findMany({ where: { restaurantId },
    orderBy: [{ event: 'asc' }, { channel: 'asc' }] });
}

export type NotifyInput = {
  restaurantId: string; event: string; vars?: Record<string, unknown>;
  recipient?: string | null; customerId?: string | null; branchId?: string | null;
  orderId?: string | null; reservationId?: string | null;
  /** Stable key for the triggering event, e.g. `order:<id>:accepted`. Retried
   *  events with the same key never create duplicate notifications. */
  idempotencyKey: string;
  channels?: string[]; // restrict to these channels (default: all enabled)
  simulateFailure?: boolean; // local test hook for retry behaviour
};

type LogRow = Awaited<ReturnType<typeof prisma.notificationLog.findFirstOrThrow>>;

/** One delivery attempt through the local console provider. */
async function attemptDelivery(log: LogRow, simulateFailure = false) {
  const attempts = log.attempts + 1;
  // Local failure hook: recipients at @fail.local always fail so retry paths
  // can be exercised honestly without a real provider.
  const fails = simulateFailure || (log.recipient ?? '').endsWith('@fail.local');
  if (fails) {
    const updated = await prisma.notificationLog.update({ where: { id: log.id }, data: {
      status: 'FAILED', attempts, provider: 'console',
      lastError: 'Console provider simulated failure (local test recipient).',
      nextRetryAt: canRetry('FAILED', attempts) ? new Date(Date.now() + retryDelayMs(attempts)) : null } });
    console.warn(`[notification:FAILED] ${log.event} via ${log.channel} to ${log.recipient ?? '-'} (attempt ${attempts})`);
    return updated;
  }
  console.log(`[notification:${log.event}:${log.channel}] to=${log.recipient ?? '-'} ${log.subject ?? ''} :: ${log.body} (logged locally, not sent)`);
  return prisma.notificationLog.update({ where: { id: log.id }, data: {
    status: 'LOGGED', attempts, provider: 'console', lastError: null,
    nextRetryAt: null, sentAt: new Date() } });
}

/** Create + deliver notifications for an event on every enabled channel.
 *  Disabled event/channel combinations are skipped entirely (settings, §25).
 *  Customer channel preferences are honoured when customerId is given. */
export async function notify(input: NotifyInput) {
  const def = eventDef(input.event);
  const templates = await prisma.notificationTemplate.findMany({
    where: { restaurantId: input.restaurantId, event: input.event, isEnabled: true,
      ...(input.channels ? { channel: { in: input.channels } } : {}) } });
  // No template rows yet (fresh install): fall back to the console default so
  // events are still logged; admins can disable once templates are seeded.
  const effective = templates.length ? templates
    : (await prisma.notificationTemplate.count({ where: { restaurantId: input.restaurantId, event: input.event } })) === 0
      ? [{ id: null as string | null, channel: 'console',
          subject: def?.defaultSubject ?? input.event, body: def?.defaultBody ?? input.event }]
      : [];

  let prefs: Record<string, boolean> = {};
  if (input.customerId) {
    const c = await prisma.customer.findUnique({ where: { id: input.customerId },
      select: { notificationPrefs: true } });
    if (c?.notificationPrefs && typeof c.notificationPrefs === 'object')
      prefs = c.notificationPrefs as Record<string, boolean>;
  }

  const results = [];
  for (const t of effective) {
    if (t.channel !== 'console' && prefs[t.channel] === false) continue; // customer opted out
    const key = `${input.idempotencyKey}:${t.channel}`;
    const existing = await prisma.notificationLog.findUnique({ where: { idempotencyKey: key } });
    if (existing) { results.push(existing); continue; } // idempotent: no duplicate
    const vars = input.vars ?? {};
    try {
      const log = await prisma.notificationLog.create({ data: {
        restaurantId: input.restaurantId, branchId: input.branchId ?? null,
        templateId: t.id, customerId: input.customerId ?? null,
        event: input.event, channel: t.channel, provider: 'console',
        recipient: input.recipient ?? null,
        subject: t.subject ? renderTemplate(t.subject, vars) : null,
        body: renderTemplate(t.body, vars),
        status: 'PENDING', idempotencyKey: key,
        orderId: input.orderId ?? null, reservationId: input.reservationId ?? null,
        payload: vars as object } });
      results.push(await attemptDelivery(log, input.simulateFailure));
    } catch (e) {
      // Unique-key race: another worker created it first — return theirs.
      const raced = await prisma.notificationLog.findUnique({ where: { idempotencyKey: key } });
      if (raced) results.push(raced); else throw e;
    }
  }
  return results;
}

export async function retryNotification(id: string, actor: CurrentUser) {
  requirePerm(actor, 'notifications.manage');
  const log = await prisma.notificationLog.findFirst({ where: { id, restaurantId: actor.restaurantId } });
  if (!log) throw new Error('Notification not found.');
  if (!canRetry(log.status, log.attempts))
    throw new Error(log.status !== 'FAILED' ? 'Only failed notifications can be retried.'
      : 'Retry limit reached for this notification.');
  const updated = await attemptDelivery(log);
  await audit(actor.id, 'notification.retry', id, { status: updated.status, attempts: updated.attempts });
  return updated;
}

/** Process due retries (called from admin + tests; a scheduler can call this too). */
export async function retryDueNotifications(restaurantId: string) {
  const due = await prisma.notificationLog.findMany({ where: { restaurantId, status: 'FAILED',
    nextRetryAt: { lte: new Date() } }, orderBy: { nextRetryAt: 'asc' }, take: 100 });
  const out = [];
  for (const log of due) if (canRetry(log.status, log.attempts)) out.push(await attemptDelivery(log));
  return out;
}

const templateSchema = z.object({
  event: z.string().min(1).max(80), channel: z.enum(NOTIFICATION_CHANNELS),
  subject: z.string().max(200).nullable().optional(), body: z.string().min(1).max(2000),
  isEnabled: z.boolean(),
});
export async function saveNotificationTemplate(raw: unknown, actor: CurrentUser) {
  requirePerm(actor, 'notifications.manage');
  const data = templateSchema.parse(raw);
  if (!eventDef(data.event)) throw new Error('Unknown notification event.');
  const row = await prisma.notificationTemplate.upsert({
    where: { restaurantId_event_channel: { restaurantId: actor.restaurantId, event: data.event, channel: data.channel } },
    update: { subject: data.subject ?? null, body: data.body, isEnabled: data.isEnabled },
    create: { restaurantId: actor.restaurantId, ...data, subject: data.subject ?? null } });
  await audit(actor.id, 'notification.template_save', row.id,
    { event: data.event, channel: data.channel, isEnabled: data.isEnabled });
  return row;
}

export async function listNotificationLogs(restaurantId: string,
  filters: { status?: string; event?: string; channel?: string } = {}, take = 100) {
  return prisma.notificationLog.findMany({ where: { restaurantId,
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.event ? { event: filters.event } : {}),
    ...(filters.channel ? { channel: filters.channel } : {}) },
    orderBy: { createdAt: 'desc' }, take });
}
