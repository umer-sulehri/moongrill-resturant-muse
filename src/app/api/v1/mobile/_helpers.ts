import { NextResponse } from 'next/server';
import { getCurrentUser, hasPermission, type CurrentUser } from '@/lib/auth/session';
import { branchScope } from '@/server/branches';
export const jsonErr = (e: unknown, fallback: string, status = 400) =>
  NextResponse.json({ error: e instanceof Error ? e.message : fallback }, { status });
/** Staff Bearer/cookie auth + permission + branch scope for mobile endpoints. */
export async function requireStaff(req: Request, permission: string) {
  const user = await getCurrentUser(req);
  if (!user) return { user: null, scope: null, response: NextResponse.json({ error: 'Unauthenticated.' }, { status: 401 }) };
  if (!hasPermission(user, permission))
    return { user: null, scope: null, response: NextResponse.json({ error: 'Forbidden.' }, { status: 403 }) };
  return { user: user as CurrentUser, scope: await branchScope(user), response: null };
}
export const num = (v: unknown) => (v == null ? null : Number(v));
