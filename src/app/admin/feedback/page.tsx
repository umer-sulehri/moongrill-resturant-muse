import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Flash } from '@/components/admin/EntityManager';
import { feedbackModerate, feedbackPublish, feedbackRespond } from '@/app/admin/customers-actions';
import { getCurrentUser, hasPermission } from '@/lib/auth/session';
import { prisma } from '@/lib/db/prisma';
import { ratingSummary } from '@/lib/feedback';
import { listFeedbackForAdmin } from '@/server/feedback';

const inp = 'rounded border border-neutral-300 px-2 py-1.5 text-sm';
const btn = 'rounded bg-neutral-900 px-3 py-1.5 text-sm text-white';
const ghost = 'rounded border border-neutral-300 bg-white px-3 py-1.5 text-sm';

export default async function FeedbackPage({ searchParams }: {
  searchParams: Promise<{ saved?: string; error?: string; status?: string; branchId?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=/admin/feedback');
  if (!hasPermission(user, 'feedback.view'))
    return <p>Feedback is restricted. Your role does not include <code>feedback.view</code>.</p>;
  const sp = await searchParams;
  const canModerate = hasPermission(user, 'feedback.moderate');
  const [rows, branches, published] = await Promise.all([
    listFeedbackForAdmin(user, { status: sp.status, branchId: sp.branchId }),
    prisma.branch.findMany({ where: { restaurantId: user.restaurantId, isActive: true },
      select: { id: true, name: true } }),
    prisma.feedback.findMany({ where: { restaurantId: user.restaurantId, status: 'APPROVED',
      isPublished: true }, select: { rating: true } }) ]);
  const summary = ratingSummary(published.map((r) => r.rating));
  return (
    <div className="max-w-6xl">
      <h1 className="text-2xl font-semibold">Feedback &amp; Reviews</h1>
      <p className="mb-4 text-sm text-neutral-500">Moderation queue (§20.3). Published reviews show
        first name only — phone/email are never published, and publication needs customer consent.
        Published average: <strong>{summary.average} / 5</strong> from {summary.count} reviews.</p>
      <Flash searchParams={sp} />
      <form method="get" className="mb-5 flex flex-wrap items-end gap-2">
        <label className="text-xs font-medium text-neutral-600">Status
          <select name="status" defaultValue={sp.status ?? ''} className={`${inp} block`}>
            <option value="">All</option><option>PENDING</option><option>APPROVED</option><option>REJECTED</option>
          </select></label>
        <label className="text-xs font-medium text-neutral-600">Branch
          <select name="branchId" defaultValue={sp.branchId ?? ''} className={`${inp} block`}>
            <option value="">All branches</option>
            {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select></label>
        <button className={btn}>Filter</button>
      </form>
      <div className="space-y-4">
        {rows.map((f) => (
          <article key={f.id} className="rounded-lg border border-neutral-200 bg-white p-4">
            <p className="flex flex-wrap justify-between gap-2 text-sm">
              <span><span aria-label={`Rated ${f.rating} of 5`}>{'★'.repeat(f.rating)}{'☆'.repeat(5 - f.rating)}</span>
                {' '}<strong>{f.title ?? 'Review'}</strong> by {f.displayName}
                {f.customer ? <> · <Link className="underline" href={`/admin/customers/${f.customer.id}`}>profile</Link>
                  {' '}({f.customer.phone}{f.customer.email ? `, ${f.customer.email}` : ''})</> : ' · guest'}
                {f.order ? ` · order ${f.order.number}` : ''}{f.branch ? ` · ${f.branch.name}` : ''}</span>
              <span className="text-neutral-500">{f.createdAt.toLocaleString()}</span>
            </p>
            <p className="mt-2 text-sm">{f.body}</p>
            <p className="mt-2 text-xs text-neutral-500">Status: <strong>{f.status}</strong>
              {' '}· {f.isPublished ? 'Published' : 'Not published'}
              {' '}· Consent to publish: {f.consentPublish ? 'yes' : 'no'}</p>
            {f.adminResponse && <p className="mt-2 rounded bg-neutral-50 p-3 text-sm">
              <strong>Our response:</strong> {f.adminResponse}</p>}
            {canModerate && (
              <div className="mt-3 flex flex-wrap gap-2">
                {f.status !== 'APPROVED' && (
                  <form action={feedbackModerate}><input type="hidden" name="id" value={f.id} />
                    <input type="hidden" name="to" value="APPROVED" /><button className={btn}>Approve</button></form>)}
                {f.status !== 'REJECTED' && (
                  <form action={feedbackModerate}><input type="hidden" name="id" value={f.id} />
                    <input type="hidden" name="to" value="REJECTED" /><button className={ghost}>Reject</button></form>)}
                {f.status === 'APPROVED' && !f.isPublished && (
                  <form action={feedbackPublish}><input type="hidden" name="id" value={f.id} />
                    <input type="hidden" name="publish" value="1" />
                    <button className={btn} disabled={!f.consentPublish}
                      title={f.consentPublish ? '' : 'Customer did not consent to publication'}>
                      Publish{f.consentPublish ? '' : ' (no consent)'}</button></form>)}
                {f.isPublished && (
                  <form action={feedbackPublish}><input type="hidden" name="id" value={f.id} />
                    <input type="hidden" name="publish" value="0" /><button className={ghost}>Unpublish</button></form>)}
              </div>)}
            {canModerate && (
              <form action={feedbackRespond} className="mt-3 flex gap-2">
                <input type="hidden" name="id" value={f.id} />
                <input name="response" required placeholder="Public response to this review…"
                  defaultValue={f.adminResponse ?? ''} className={`${inp} flex-1`} />
                <button className={ghost}>{f.adminResponse ? 'Update response' : 'Respond'}</button>
              </form>)}
          </article>))}
        {rows.length === 0 && <p className="text-neutral-500">No feedback matches.</p>}
      </div>
    </div>
  );
}
