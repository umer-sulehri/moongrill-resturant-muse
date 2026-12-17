import { NextRequest, NextResponse } from 'next/server';
// Edge gate for /admin (session-cookie presence; full validation server-side)
// + request correlation ID on API responses (spec §27).
export function middleware(req: NextRequest) {
  if (req.nextUrl.pathname.startsWith('/admin') && !req.cookies.get('mg_session')?.value) {
    const url = req.nextUrl.clone(); url.pathname = '/login'; url.searchParams.set('next', req.nextUrl.pathname);
    return NextResponse.redirect(url);
  }
  const res = NextResponse.next();
  if (req.nextUrl.pathname.startsWith('/api/')) {
    res.headers.set('x-request-id', req.headers.get('x-request-id') ?? crypto.randomUUID());
    res.headers.set('Cache-Control', 'no-store');
  }
  return res;
}
export const config = { matcher: ['/admin/:path*', '/api/:path*'] };
