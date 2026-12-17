import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getCurrentUser, hasPermission } from '@/lib/auth/session';
import { REPORTS, buildReport } from '@/server/reports';
const inp = 'rounded border border-neutral-300 px-2 py-1.5 text-sm';
const lbl = 'text-xs font-medium text-neutral-600';
export default async function ReportsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=/admin/reports');
  if (!hasPermission(user, 'reports.view') && !hasPermission(user, 'finance.view'))
    return <p>Reports are restricted. Your role does not include <code>reports.view</code>.</p>;
  const sp = await searchParams;
  const to = sp.to ? new Date(`${sp.to}T23:59:59`) : new Date();
  const from = sp.from ? new Date(`${sp.from}T00:00:00`) : new Date(to.getTime() - 29 * 864e5);
  const report = await buildReport(user.restaurantId, sp.report ?? 'sales-summary',
    { from, to, service: sp.service || undefined, channel: sp.channel || undefined,
      grain: (sp.grain as 'day' | 'week' | 'month') || 'day' });
  const page = Math.max(1, Number(sp.page) || 1), pageSize = 25;
  const pageRows = report.rows.slice((page - 1) * pageSize, page * pageSize);
  const qs = (extra: Record<string, string>) => new URLSearchParams({
    report: report.key, from: report.from, to: report.to,
    ...(sp.service ? { service: sp.service } : {}), ...(sp.channel ? { channel: sp.channel } : {}),
    ...(sp.grain ? { grain: sp.grain } : {}), ...extra }).toString();
  return (
    <div className="max-w-6xl">
      <h1 className="text-2xl font-semibold">Reports</h1>
      <p className="mb-4 text-sm text-neutral-500">All figures are computed from database records for the selected range. Generated {new Date(report.generatedAt).toLocaleString('en-PK')}.</p>
      <form method="get" className="mb-4 flex flex-wrap items-end gap-2">
        <label className={lbl}>Report<select name="report" defaultValue={report.key} className={`${inp} block`}>
          {REPORTS.map((r) => <option key={r.key} value={r.key}>{r.title}</option>)}</select></label>
        <label className={lbl}>From<input type="date" name="from" defaultValue={report.from} className={`${inp} block`} /></label>
        <label className={lbl}>To<input type="date" name="to" defaultValue={report.to} className={`${inp} block`} /></label>
        <label className={lbl}>Service<select name="service" defaultValue={sp.service ?? ''} className={`${inp} block`}>
          <option value="">All services</option><option>DINE_IN</option><option>PICKUP</option><option>DELIVERY</option></select></label>
        <label className={lbl}>Channel<select name="channel" defaultValue={sp.channel ?? ''} className={`${inp} block`}>
          <option value="">All channels</option><option>WEBSITE</option><option>POS</option><option>ADMIN</option><option>PHONE</option></select></label>
        <label className={lbl}>Period grain<select name="grain" defaultValue={sp.grain ?? 'day'} className={`${inp} block`}>
          <option value="day">Day</option><option value="week">Week</option><option value="month">Month</option></select></label>
        <button className="rounded bg-neutral-900 px-4 py-2 text-sm text-white">Run report</button>
        <a className="rounded border border-neutral-300 bg-white px-4 py-2 text-sm" href={`/admin/reports/export?${qs({})}`}>Export CSV</a>
      </form>
      <div className="mb-4 flex flex-wrap gap-1.5">
        {REPORTS.map((r) => <Link key={r.key} href={`/admin/reports?${qs({ report: r.key })}`}
          className={`rounded-full border px-2.5 py-1 text-xs ${r.key === report.key ? 'bg-neutral-900 text-white' : 'bg-white'}`}>{r.title}</Link>)}
      </div>
      <section className="overflow-x-auto rounded-lg border border-neutral-200 bg-white p-4">
        <h2 className="font-semibold">{report.title}</h2>
        <p className="mb-3 text-xs text-neutral-500">{report.definition} Range {report.from} → {report.to}.</p>
        {report.rows.length === 0
          ? <p className="py-8 text-center text-neutral-500">No data for this report in the selected range.</p>
          : <table className="w-full text-left text-sm"><thead><tr className="border-b text-neutral-500">
              {report.columns.map((c) => <th key={c} className="py-1 pr-4">{c}</th>)}</tr></thead>
            <tbody>{pageRows.map((row, i) => <tr key={i} className="border-b border-neutral-100">
              {row.map((cell, j) => <td key={j} className="py-1.5 pr-4">{typeof cell === 'number' ? cell.toLocaleString('en-PK') : cell}</td>)}</tr>)}</tbody></table>}
        {report.rows.length > pageSize && <p className="mt-3 flex gap-3 text-sm">
          {page > 1 && <Link className="underline" href={`/admin/reports?${qs({ page: String(page - 1) })}`}>← Previous</Link>}
          <span>Page {page} of {Math.ceil(report.rows.length / pageSize)}</span>
          {page * pageSize < report.rows.length && <Link className="underline" href={`/admin/reports?${qs({ page: String(page + 1) })}`}>Next →</Link>}
        </p>}
      </section>
    </div>
  );
}
