// Notification catalogue + template rendering (project.md §25). Pure, unit-tested.
// Local provider is "console": messages are logged, never really sent — stated honestly in UI.

export const NOTIFICATION_CHANNELS = ['console', 'email', 'whatsapp', 'push', 'in_app'] as const;
export type NotificationChannel = (typeof NOTIFICATION_CHANNELS)[number];

export const NOTIFICATION_EVENTS: { event: string; label: string; audience: 'customer' | 'staff';
  defaultSubject: string; defaultBody: string }[] = [
  { event: 'order.created', label: 'New online order', audience: 'customer',
    defaultSubject: 'Order {{orderNumber}} received',
    defaultBody: 'Hi {{customerName}}, we received your order {{orderNumber}} ({{service}}). Total {{total}}. We will confirm shortly.' },
  { event: 'order.accepted', label: 'Order accepted', audience: 'customer',
    defaultSubject: 'Order {{orderNumber}} accepted',
    defaultBody: 'Hi {{customerName}}, your order {{orderNumber}} has been accepted and is being prepared.' },
  { event: 'order.ready', label: 'Order ready', audience: 'customer',
    defaultSubject: 'Order {{orderNumber}} is ready',
    defaultBody: 'Hi {{customerName}}, your order {{orderNumber}} is ready.' },
  { event: 'order.out_for_delivery', label: 'Delivery dispatched', audience: 'customer',
    defaultSubject: 'Order {{orderNumber}} is on its way',
    defaultBody: 'Hi {{customerName}}, your order {{orderNumber}} is out for delivery.' },
  { event: 'order.completed', label: 'Order completed', audience: 'customer',
    defaultSubject: 'Thanks for ordering — {{orderNumber}}',
    defaultBody: 'Hi {{customerName}}, order {{orderNumber}} is complete. You earned {{pointsEarned}} loyalty points.' },
  { event: 'order.cancelled', label: 'Order cancelled', audience: 'customer',
    defaultSubject: 'Order {{orderNumber}} cancelled',
    defaultBody: 'Hi {{customerName}}, your order {{orderNumber}} was cancelled. {{reason}}' },
  { event: 'reservation.created', label: 'New reservation', audience: 'customer',
    defaultSubject: 'Reservation {{reference}} received',
    defaultBody: 'Hi {{customerName}}, your reservation {{reference}} for {{guestCount}} guests at {{startsAt}} is {{status}}.' },
  { event: 'reservation.confirmed', label: 'Reservation confirmation', audience: 'customer',
    defaultSubject: 'Reservation {{reference}} confirmed',
    defaultBody: 'Hi {{customerName}}, your table for {{guestCount}} on {{startsAt}} is confirmed ({{reference}}).' },
  { event: 'reservation.reminder', label: 'Reservation reminder', audience: 'customer',
    defaultSubject: 'Reminder: reservation {{reference}}',
    defaultBody: 'Hi {{customerName}}, a reminder about your reservation {{reference}} at {{startsAt}}.' },
  { event: 'reservation.cancelled', label: 'Reservation cancelled', audience: 'customer',
    defaultSubject: 'Reservation {{reference}} cancelled',
    defaultBody: 'Hi {{customerName}}, your reservation {{reference}} has been cancelled.' },
  { event: 'customer.welcome', label: 'Customer welcome', audience: 'customer',
    defaultSubject: 'Welcome to Moon Grill',
    defaultBody: 'Hi {{customerName}}, welcome to Moon Grill. Earn loyalty points on every order.' },
  { event: 'customer.password_reset', label: 'Password reset', audience: 'customer',
    defaultSubject: 'Reset your Moon Grill password',
    defaultBody: 'Hi {{customerName}}, use this local reset token within 60 minutes: {{resetToken}}' },
  { event: 'loyalty.points_earned', label: 'Loyalty points earned', audience: 'customer',
    defaultSubject: 'You earned {{points}} points',
    defaultBody: 'Hi {{customerName}}, you earned {{points}} loyalty points. Balance: {{balance}}.' },
  { event: 'loyalty.points_expiring', label: 'Loyalty points expiring', audience: 'customer',
    defaultSubject: 'Your points expire soon',
    defaultBody: 'Hi {{customerName}}, {{points}} loyalty points expire on {{expiresAt}}.' },
  { event: 'feedback.published', label: 'Feedback published', audience: 'customer',
    defaultSubject: 'Your review is live',
    defaultBody: 'Hi {{customerName}}, thanks — your review has been published.' },
  { event: 'staff.new_order', label: 'Staff: new online order', audience: 'staff',
    defaultSubject: 'New order {{orderNumber}}',
    defaultBody: 'New {{service}} order {{orderNumber}} from {{customerName}}, total {{total}}.' },
  { event: 'staff.low_stock', label: 'Staff: low stock', audience: 'staff',
    defaultSubject: 'Low stock: {{itemName}}',
    defaultBody: '{{itemName}} is low on stock ({{quantity}} left).' },
  { event: 'staff.expiring_stock', label: 'Staff: expiring stock', audience: 'staff',
    defaultSubject: 'Expiring stock: {{itemName}}',
    defaultBody: '{{itemName}} expires on {{expiresAt}}.' },
  { event: 'staff.purchase_approval', label: 'Staff: purchase approval', audience: 'staff',
    defaultSubject: 'Purchase approval needed',
    defaultBody: 'Purchase order {{reference}} needs approval.' },
  { event: 'staff.supplier_payment_due', label: 'Staff: supplier payment due', audience: 'staff',
    defaultSubject: 'Supplier payment due',
    defaultBody: 'Payment to {{supplierName}} of {{amount}} is due {{dueAt}}.' },
  { event: 'staff.leave_request', label: 'Staff: leave request', audience: 'staff',
    defaultSubject: 'Leave request from {{employeeName}}',
    defaultBody: '{{employeeName}} requested leave from {{startsAt}} to {{endsAt}}.' },
  { event: 'staff.payroll_approval', label: 'Staff: payroll approval', audience: 'staff',
    defaultSubject: 'Payroll approval needed',
    defaultBody: 'Payroll run {{reference}} needs approval.' },
  { event: 'staff.register_variance', label: 'Staff: register variance', audience: 'staff',
    defaultSubject: 'Cash register variance',
    defaultBody: 'Register closed with a variance of {{variance}}.' },
  { event: 'newsletter.campaign', label: 'Newsletter campaign', audience: 'customer',
    defaultSubject: '{{subject}}', defaultBody: '{{body}}' },
];
export const eventDef = (event: string) => NOTIFICATION_EVENTS.find((e) => e.event === event);

/** Render {{variable}} placeholders; unknown variables render empty (never leak template syntax). */
export function renderTemplate(template: string, vars: Record<string, unknown>): string {
  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, key: string) => {
    const v = vars[key];
    return v == null ? '' : String(v);
  }).replace(/[ \t]{2,}/g, ' ').trim();
}

export const MAX_NOTIFICATION_ATTEMPTS = 5;
/** Exponential backoff before retry attempt n (1-based): 1m, 5m, 25m, 2h, 10h. */
export function retryDelayMs(attempt: number): number {
  return Math.min(10 * 3600_000, 60_000 * 5 ** Math.max(0, attempt - 1));
}
export const canRetry = (status: string, attempts: number) =>
  status === 'FAILED' && attempts < MAX_NOTIFICATION_ATTEMPTS;
