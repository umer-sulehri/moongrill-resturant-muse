import { notFound, redirect } from 'next/navigation';
import { getCurrentUser, hasPermission } from '@/lib/auth/session';
import { prisma } from '@/lib/db/prisma';
import { formatPrice } from '@/lib/format';
import { poLineTotal } from '@/lib/inventory';

/** Printable / exportable purchase order (§17.2) — browser print to PDF. */
export default async function PurchaseOrderPrintPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=/admin/purchases');
  if (!hasPermission(user, 'purchases.view')) return <p>Your role does not include <code>purchases.view</code>.</p>;
  const { id } = await params;
  const po = await prisma.purchaseOrder.findFirst({ where: { id, restaurantId: user.restaurantId },
    include: { supplier: true, lines: { include: { inventoryItem: true } } } });
  if (!po) notFound();
  const total = po.lines.reduce((s, l) => s + poLineTotal(Number(l.quantity), Number(l.expectedUnitCost)), 0);
  const csv = ['code,item,quantity,unit,expected_unit_cost,line_total,received',
    ...po.lines.map((l) => [l.inventoryItem.code, `"${l.inventoryItem.name}"`, Number(l.quantity), l.unit,
      Number(l.expectedUnitCost), poLineTotal(Number(l.quantity), Number(l.expectedUnitCost)),
      Number(l.receivedQuantity)].join(','))].join('\n');

  return (
    <div className="max-w-3xl rounded-lg border border-neutral-200 bg-white p-8 print:border-0">
      <p className="text-xs uppercase tracking-[0.25em] text-neutral-500">Moon Grill — Purchase Order</p>
      <h1 className="mt-1 text-2xl font-semibold">{po.number}</h1>
      <dl className="mt-4 grid grid-cols-2 gap-2 text-sm">
        <dt className="text-neutral-500">Supplier</dt><dd>{po.supplier.name}</dd>
        <dt className="text-neutral-500">Contact</dt>
        <dd>{[po.supplier.contactPerson, po.supplier.phone, po.supplier.email].filter(Boolean).join(' · ') || '—'}</dd>
        <dt className="text-neutral-500">Status</dt><dd>{po.status.replaceAll('_', ' ')}</dd>
        <dt className="text-neutral-500">Expected date</dt>
        <dd>{po.expectedDate ? po.expectedDate.toISOString().slice(0, 10) : '—'}</dd>
        {po.notes && <><dt className="text-neutral-500">Notes</dt><dd>{po.notes}</dd></>}
      </dl>
      <table className="mt-6 w-full text-left text-sm">
        <thead><tr className="border-b text-xs uppercase text-neutral-500">
          <th className="py-2">Code</th><th className="py-2">Item</th><th className="py-2">Qty</th>
          <th className="py-2">Unit cost</th><th className="py-2 text-right">Line total</th><th className="py-2">Received</th></tr></thead>
        <tbody>{po.lines.map((l) => <tr key={l.id} className="border-b last:border-0">
          <td className="py-2">{l.inventoryItem.code}</td><td className="py-2">{l.inventoryItem.name}</td>
          <td className="py-2">{Number(l.quantity)} {l.unit}</td>
          <td className="py-2">{formatPrice(Number(l.expectedUnitCost))}</td>
          <td className="py-2 text-right">{formatPrice(poLineTotal(Number(l.quantity), Number(l.expectedUnitCost)))}</td>
          <td className="py-2">{Number(l.receivedQuantity)}</td></tr>)}</tbody>
        <tfoot><tr><td colSpan={4} className="py-3 font-medium">Expected total</td>
          <td className="py-3 text-right font-semibold">{formatPrice(total)}</td><td /></tr></tfoot>
      </table>
      <p className="mt-6 text-xs text-neutral-500 print:hidden">
        Use your browser&apos;s Print → Save as PDF, or copy the CSV export below.</p>
      <textarea readOnly rows={po.lines.length + 2} defaultValue={csv}
        className="mt-2 w-full rounded border border-neutral-300 p-2 font-mono text-xs print:hidden"
        aria-label="CSV export" />
    </div>
  );
}
