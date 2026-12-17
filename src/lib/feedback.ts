// Feedback moderation rules (project.md §20.3). Pure, unit-tested.
// Private customer details are never published: public projection carries only
// first name (with consent), rating, text, admin response and date.

export type FeedbackStatusKey = 'PENDING' | 'APPROVED' | 'REJECTED';

export function moderateTransition(from: FeedbackStatusKey, to: FeedbackStatusKey): boolean {
  if (from === to) return false;
  // Re-moderation is allowed (approve a rejected item, reject an approved one),
  // but nothing returns to PENDING once decided.
  return to === 'APPROVED' || to === 'REJECTED';
}

/** Publishable only when approved AND the customer consented to publication. */
export const canPublish = (f: { status: string; consentPublish: boolean }) =>
  f.status === 'APPROVED' && f.consentPublish;

export function publicFeedback<T extends {
  id: string; rating: number; title: string | null; body: string; displayName: string;
  adminResponse: string | null; respondedAt: Date | null; createdAt: Date; branchId: string | null;
}>(f: T) {
  return {
    id: f.id, rating: f.rating, title: f.title, body: f.body,
    // First name only — no surname, phone, email or address ever leaves the server.
    displayName: f.displayName.trim().split(/\s+/)[0] || 'Guest',
    adminResponse: f.adminResponse, respondedAt: f.respondedAt,
    createdAt: f.createdAt, branchId: f.branchId,
  };
}

export function ratingSummary(ratings: number[]) {
  if (!ratings.length) return { count: 0, average: 0, distribution: [0, 0, 0, 0, 0] };
  const distribution = [0, 0, 0, 0, 0];
  for (const r of ratings) if (r >= 1 && r <= 5) distribution[r - 1]++;
  return { count: ratings.length,
    average: Math.round(ratings.reduce((s, r) => s + r, 0) / ratings.length * 10) / 10,
    distribution };
}
