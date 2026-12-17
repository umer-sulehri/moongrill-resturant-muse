import { NextRequest, NextResponse } from 'next/server';
// Edge gate: presence of session cookie. Full validation happens server-side in layouts/APIs.
export function middleware(req: NextRequest) {
  if (!req.cookies.get('mg_session')?.value) {
    const url = req.nextUrl.clone(); url.pathname = '/login'; url.searchParams.set('next', req.nextUrl.pathname);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}
export const config = { matcher: ['/admin/:path*'] };
