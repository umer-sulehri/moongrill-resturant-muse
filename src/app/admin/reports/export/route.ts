import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser, hasPermission } from '@/lib/auth/session';
import { buildReport } from '@/server/reports';
import { toCsv } from '@/lib/finance';
export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 });
  if (!hasPermission(user, 'reports.view') && !hasPermission(user, 'finance.view'))
    return NextResponse.json({ error: 'Missing permission: reports.view' }, { status: 403 });
  const sp = req.nextUrl.searchParams;
  const to = sp.get('to') ? new Date(`${sp.get('to')}T23:59:59`) : new Date();
  const from = sp.get('from') ? new Date(`${sp.get('from')}T00:00:00`) : new Date(to.getTime() - 29 * 864e5);
  const report = await buildReport(user.restaurantId, sp.get('report') ?? 'sales-summary',
    { from, to, service: sp.get('service') || undefined, channel: sp.get('channel') || undefined,
      grain: (sp.get('grain') as 'day' | 'week' | 'month') || 'day' });
  const csv = `# ${report.title} (${report.from} to ${report.to})\n# ${report.definition}\n` + toCsv(report.columns, report.rows);
  return new NextResponse(csv, { headers: { 'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': `attachment; filename="${report.key}-${report.from}-${report.to}.csv"` } });
}
