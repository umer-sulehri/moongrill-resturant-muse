/**
 * In-memory fixed-window rate limiter (Phase 12).
 * Per-instance only: correct for a single Node process / VPS deployment.
 * For multi-instance scale-out, replace the store with Redis — the API
 * (checkRateLimit) stays the same. Keys should combine route + IP (+ email
 * where relevant) so one abuser cannot lock out everyone.
 */
type Bucket = { count: number; resetAt: number };
const buckets = new Map<string, Bucket>();
const MAX_BUCKETS = 10_000;

export function clientIp(req: Request): string {
  const fwd = req.headers.get('x-forwarded-for');
  if (fwd) return fwd.split(',')[0].trim();
  return req.headers.get('x-real-ip') ?? 'unknown';
}

/** Returns true when the request is allowed, false when over the limit. */
export function checkRateLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const rec = buckets.get(key);
  if (!rec || rec.resetAt <= now) {
    if (buckets.size >= MAX_BUCKETS) {
      // Evict expired entries to bound memory under key-spraying.
      for (const [k, v] of buckets) if (v.resetAt <= now) buckets.delete(k);
      if (buckets.size >= MAX_BUCKETS) return true; // fail open rather than OOM
    }
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (rec.count >= limit) return false;
  rec.count += 1;
  return true;
}

export function rateLimitResponse(): Response {
  return Response.json(
    { error: 'Too many requests. Please wait a moment and try again.' },
    { status: 429, headers: { 'Retry-After': '60' } },
  );
}

/** Convenience guard for public POST routes. Returns a 429 Response or null. */
export function guardPublicPost(req: Request, route: string, limit = 20, windowMs = 60_000): Response | null {
  return checkRateLimit(`${route}:${clientIp(req)}`, limit, windowMs) ? null : rateLimitResponse();
}
