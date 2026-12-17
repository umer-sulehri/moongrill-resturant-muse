import { prisma } from '@/lib/db/prisma';
import { dec, round2, bucketKey, dayKey, computeProfitLoss } from '@/lib/finance';

// Phase 9 reports (project.md §18.4, §23). Every report is computed from DB rows in the
// selected range; definitions document the accounting assumptions (§18.4).
export interface ReportDef { key: string; title: string; definition: string }
export const REPORTS: ReportDef[] = [
  ['sales-summary', 'Sales summary', 'Non-cancelled, non-draft orders: revenue = subtotal − discounts + service + delivery (tax excluded); cash received = payments − refunds; receivables = grand total − net paid.'],
  ['sales-by-period', 'Sales by day / week / month', 'Revenue (as sales summary) bucketed by order date.'],
  ['sales-by-service', 'Sales by service', 'Revenue and order count per dine-in / pickup / delivery.'],
  ['sales-by-channel', 'Sales by channel', 'Revenue and order count per website / POS / admin / phone.'],
  ['sales-by-category', 'Sales by category', 'Item line totals grouped by category snapshot on the order item.'],
  ['sales-by-item', 'Sales by menu item', 'Quantity and line-total revenue per dish snapshot.'],
  ['best-sellers', 'Best-selling items', 'Top 10 dishes by quantity sold in range.'],
  ['low-sellers', 'Low-performing items', 'Published dishes with the fewest sales in range (including zero).'],
  ['discounts-coupons', 'Discounts and coupons', 'Coupon + manual discounts per order; totals reconcile to discountTotal.'],
  ['refunds-cancellations', 'Refunds and cancellations', 'Refund payments and cancelled orders with reasons.'],
  ['payment-methods', 'Payment methods', 'Payments minus refunds grouped by method (cash received).'],
  ['register-closing', 'Cash register closing', 'Closed shifts: opening, expected vs counted cash, variance.'],
  ['expenses-by-category', 'Expenses by category', 'Posted (non-voided) expenses grouped by category.'],
  ['profit-loss', 'Profit and loss', 'Revenue excl. tax − COGS (order cost snapshots, not purchases) = gross; + other income − operating expenses − payroll = net. Purchases, cash received and receivables are memo lines only.'],
  ['income-vs-expenses', 'Income vs expenses', 'Ledger inflows (excl. transfers/deposits) vs outflows (excl. transfers/withdrawals) by day.'],
  ['cash-flow', 'Cash flow', 'All ledger movements by type and account; transfers net to zero across accounts.'],
  ['receivables', 'Outstanding customer balances', 'Orders where grand total exceeds net payments.'],
  ['supplier-payables', 'Supplier payables', 'Invoice amount − payments − credit notes, per supplier.'],
  ['payroll-expense', 'Payroll expense', 'Paid payroll lines in range (net payable).'],
  ['tax-summary', 'Tax summary', 'Tax collected on orders minus tax recorded on expenses/invoices (input tax).'],
  ['food-cost', 'Food cost and gross margin', 'COGS from cost snapshots ÷ revenue; per-dish margin where cost is known.'],
  ['ingredient-consumption', 'Ingredient consumption', 'SALE_CONSUMPTION stock movements grouped by ingredient.'],
  ['inventory-valuation', 'Inventory valuation', 'Current stock (movement-derived) × weighted-average cost.'],
  ['stock-movements', 'Stock movement', 'All stock movements in range with signed quantity and cost.'],
  ['wastage', 'Wastage', 'Recorded wastage quantity and estimated cost by reason.'],
  ['expiry', 'Expiry', 'Batches expiring within 30 days or already expired with stock remaining.'],
  ['purchase-history', 'Purchase history', 'Purchase orders with expected value and status.'],
  ['attendance', 'Employee attendance', 'Attendance status counts, worked and overtime hours per employee.'],
  ['payroll', 'Payroll', 'Payroll runs and lines with net payable and payment status.'],
  ['reservations', 'Reservation volume / no-show', 'Reservations by status; no-show rate = no-shows ÷ (completed + no-shows + seated).'],
  ['table-utilization', 'Table utilization', 'Table sessions and occupied minutes per table in range.'],
  ['delivery-performance', 'Delivery performance', 'Delivery orders by status and average grand total; dispatch = OUT_FOR_DELIVERY history.'],
  ['repeat-customers', 'Customer repeat-order trends', 'Customers by order count, spend and last order in range.'],
].map(([key, title, definition]) => ({ key, title, definition }));

export interface ReportResult { key: string; title: string; definition: string;
  columns: string[]; rows: (string | number)[][]; generatedAt: string; from: string; to: string }
export interface ReportFilters { from: Date; to: Date; service?: string; channel?: string; grain?: 'day' | 'week' | 'month' }

const isSale = (o: { status: string }) => !['CANCELLED', 'DRAFT'].includes(o.status);
const revenueOf = (o: { subtotal: unknown; discountTotal: unknown; serviceChargeTotal: unknown; deliveryFee: unknown }) =>
  round2(dec(o.subtotal) - dec(o.discountTotal) + dec(o.serviceChargeTotal) + dec(o.deliveryFee));
const group = <T,>(rows: T[], key: (r: T) => string) => {
  const m = new Map<string, T[]>(); for (const r of rows) { const k = key(r); m.set(k, [...(m.get(k) ?? []), r]); } return m;
};
const sum = <T,>(rows: T[], f: (r: T) => number) => round2(rows.reduce((s, r) => s + f(r), 0));

export async function buildReport(restaurantId: string, key: string, f: ReportFilters): Promise<ReportResult> {
  const def = REPORTS.find((r) => r.key === key) ?? REPORTS[0];
  const range = { gte: f.from, lte: f.to };
  const orderWhere = { restaurantId, createdAt: range,
    ...(f.service ? { service: f.service as never } : {}), ...(f.channel ? { channel: f.channel as never } : {}) };
  const [orders, payments, expenses, txns, movements, items, batches, wastage, pos, invoices,
    attendance, payrollLines, reservations, sessions, tables, menuItems] = await Promise.all([
    prisma.order.findMany({ where: orderWhere, include: { items: true, payments: true }, orderBy: { createdAt: 'asc' } }),
    prisma.payment.findMany({ where: { createdAt: range, order: { restaurantId,
      ...(f.service ? { service: f.service as never } : {}), ...(f.channel ? { channel: f.channel as never } : {}) } },
      include: { order: { select: { number: true } } }, orderBy: { createdAt: 'asc' } }),
    prisma.expense.findMany({ where: { restaurantId, date: range, status: 'POSTED' }, include: { category: true }, orderBy: { date: 'asc' } }),
    prisma.financeTransaction.findMany({ where: { restaurantId, date: range }, include: { account: { select: { name: true } } }, orderBy: { date: 'asc' } }),
    prisma.stockMovement.findMany({ where: { restaurantId, createdAt: range }, include: { inventoryItem: { select: { name: true, code: true } } }, orderBy: { createdAt: 'asc' } }),
    prisma.inventoryItem.findMany({ where: { restaurantId } }),
    prisma.stockBatch.findMany({ where: { inventoryItem: { restaurantId }, quantityRemaining: { gt: 0 } }, include: { inventoryItem: { select: { name: true } } }, orderBy: { expiryDate: 'asc' } }),
    prisma.wastageRecord.findMany({ where: { restaurantId, createdAt: range, status: 'RECORDED' }, include: { inventoryItem: { select: { name: true } } } }),
    prisma.purchaseOrder.findMany({ where: { restaurantId, createdAt: range }, include: { supplier: { select: { name: true } }, lines: true }, orderBy: { createdAt: 'desc' } }),
    prisma.supplierInvoice.findMany({ where: { restaurantId }, include: { supplier: { select: { name: true } }, payments: true, creditNotes: true } }),
    prisma.attendance.findMany({ where: { date: range, employee: { restaurantId } }, include: { employee: { select: { firstName: true, lastName: true, employeeCode: true } } } }),
    prisma.payrollLine.findMany({ where: { payrollRun: { restaurantId },
      OR: [{ paidAt: range }, { payrollRun: { periodStart: { lte: f.to }, periodEnd: { gte: f.from } } }] },
      include: { employee: { select: { firstName: true, lastName: true } }, payrollRun: true } }),
    prisma.reservation.findMany({ where: { restaurantId, startsAt: range } }),
    prisma.tableSession.findMany({ where: { restaurantId, startedAt: range }, include: { table: { select: { number: true } } } }),
    prisma.diningTable.findMany({ where: { restaurantId } }),
    prisma.menuItem.findMany({ where: { restaurantId, isActive: true }, select: { name: true } }),
  ]);
  const sales = orders.filter(isSale);
  const paidNet = (o: (typeof orders)[number]) => round2(o.payments.reduce((s, p) => s + (p.kind === 'REFUND' ? -dec(p.amount) : dec(p.amount)), 0));
  const revenue = sum(sales, revenueOf);
  const cogs = round2(sales.flatMap((o) => o.items).reduce((s, i) => s + dec(i.costSnapshot) * i.quantity, 0));
  const cashReceived = round2(payments.reduce((s, p) => s + (p.kind === 'REFUND' ? -dec(p.amount) : dec(p.amount)), 0));
  const receivables = round2(sales.reduce((s, o) => s + Math.max(0, dec(o.grandTotal) - paidNet(o)), 0));
  const opex = sum(expenses.filter((e) => e.category.name !== 'Salaries'), (e) => dec(e.amount));
  const payrollExpense = round2(payrollLines.filter((l) => l.status === 'PAID' && l.paidAt && l.paidAt >= f.from && l.paidAt <= f.to)
    .reduce((s, l) => s + dec(l.netPayable), 0));
  const otherIncome = round2(txns.filter((t) => t.type === 'INCOME' && t.referenceType === 'manual')
    .reduce((s, t) => s + dec(t.amount), 0));
  const purchases = round2(invoices.filter((i) => i.invoiceDate >= f.from && i.invoiceDate <= f.to)
    .reduce((s, i) => s + dec(i.amount), 0));
  const pl = computeProfitLoss({ revenue, taxCollected: sum(sales, (o) => dec(o.taxTotal)),
    discounts: sum(sales, (o) => dec(o.discountTotal)),
    refunds: round2(payments.filter((p) => p.kind === 'REFUND').reduce((s, p) => s + dec(p.amount), 0)),
    cogs, operatingExpenses: opex, payrollExpense, otherIncome, cashReceived, receivables,
    inventoryPurchases: purchases });

  let columns: string[] = []; let rows: (string | number)[][] = [];
  const itemRows = () => {
    const byItem = group(sales.flatMap((o) => o.items), (i) => i.nameSnapshot);
    return [...byItem.entries()].map(([name, lines]) => ({ name,
      qty: lines.reduce((s, i) => s + i.quantity, 0),
      revenue: round2(lines.reduce((s, i) => s + dec(i.lineTotal), 0)),
      cost: round2(lines.reduce((s, i) => s + dec(i.costSnapshot) * i.quantity, 0)) }));
  };
  switch (def.key) {
    case 'sales-summary':
      columns = ['Metric', 'Amount (PKR)'];
      rows = [['Orders (non-cancelled)', sales.length], ['Gross subtotal', sum(sales, (o) => dec(o.subtotal))],
        ['Discounts', -pl.discounts], ['Service charges', sum(sales, (o) => dec(o.serviceChargeTotal))],
        ['Delivery fees', sum(sales, (o) => dec(o.deliveryFee))], ['Revenue (excl. tax)', revenue],
        ['Tax collected', pl.taxCollected], ['Grand total billed', sum(sales, (o) => dec(o.grandTotal))],
        ['Cash received (payments − refunds)', cashReceived], ['Refunds', pl.refunds],
        ['Outstanding receivables', receivables], ['Average order value', sales.length ? round2(revenue / sales.length) : 0]];
      break;
    case 'sales-by-period': {
      columns = ['Period', 'Orders', 'Revenue', 'Tax', 'Grand total'];
      rows = [...group(sales, (o) => bucketKey(o.createdAt, f.grain ?? 'day')).entries()].sort()
        .map(([k, os]) => [k, os.length, sum(os, revenueOf), sum(os, (o) => dec(o.taxTotal)), sum(os, (o) => dec(o.grandTotal))]);
      break; }
    case 'sales-by-service': case 'sales-by-channel': {
      const field = def.key === 'sales-by-service' ? 'service' : 'channel';
      columns = [field === 'service' ? 'Service' : 'Channel', 'Orders', 'Revenue', 'Grand total', 'Avg order'];
      rows = [...group(sales, (o) => o[field]).entries()].map(([k, os]) =>
        [k, os.length, sum(os, revenueOf), sum(os, (o) => dec(o.grandTotal)), round2(sum(os, revenueOf) / os.length)]);
      break; }
    case 'sales-by-category': {
      columns = ['Category', 'Quantity', 'Revenue'];
      rows = [...group(sales.flatMap((o) => o.items), (i) => i.categorySnapshot ?? 'Uncategorised').entries()]
        .map(([k, lines]) => [k, lines.reduce((s, i) => s + i.quantity, 0), round2(lines.reduce((s, i) => s + dec(i.lineTotal), 0))])
        .sort((a, b) => Number(b[2]) - Number(a[2]));
      break; }
    case 'sales-by-item': case 'best-sellers': {
      columns = ['Dish', 'Quantity', 'Revenue', 'Known cost', 'Margin'];
      rows = itemRows().sort((a, b) => b.qty - a.qty)
        .slice(0, def.key === 'best-sellers' ? 10 : undefined)
        .map((r) => [r.name, r.qty, r.revenue, r.cost, round2(r.revenue - r.cost)]);
      break; }
    case 'low-sellers': {
      const sold = new Map(itemRows().map((r) => [r.name, r]));
      columns = ['Dish', 'Quantity sold', 'Revenue'];
      rows = menuItems.map((m) => [m.name, sold.get(m.name)?.qty ?? 0, sold.get(m.name)?.revenue ?? 0] as (string | number)[])
        .sort((a, b) => Number(a[1]) - Number(b[1])).slice(0, 15);
      break; }
    case 'discounts-coupons':
      columns = ['Order', 'Date', 'Coupon', 'Coupon/manual discount', 'Total discount'];
      rows = sales.filter((o) => dec(o.discountTotal) > 0).map((o) =>
        [o.number, dayKey(o.createdAt), o.couponCode ?? '—', dec(o.manualDiscount), dec(o.discountTotal)]);
      rows.push(['TOTAL', '', '', '', pl.discounts]);
      break;
    case 'refunds-cancellations':
      columns = ['Type', 'Order', 'Date', 'Amount / total', 'Reason'];
      rows = [...payments.filter((p) => p.kind === 'REFUND').map((p) =>
          ['Refund', p.order.number, dayKey(p.createdAt), dec(p.amount), p.reason ?? ''] as (string | number)[]),
        ...orders.filter((o) => o.status === 'CANCELLED').map((o) =>
          ['Cancelled', o.number, dayKey(o.createdAt), dec(o.grandTotal), o.cancelReason ?? ''] as (string | number)[])];
      break;
    case 'payment-methods':
      columns = ['Method', 'Payments', 'Refunds', 'Net received'];
      rows = [...group(payments, (p) => p.method).entries()].map(([k, ps]) => [k,
        round2(ps.filter((p) => p.kind === 'PAYMENT').reduce((s, p) => s + dec(p.amount), 0)),
        round2(ps.filter((p) => p.kind === 'REFUND').reduce((s, p) => s + dec(p.amount), 0)),
        round2(ps.reduce((s, p) => s + (p.kind === 'REFUND' ? -dec(p.amount) : dec(p.amount)), 0))]);
      break;
    case 'register-closing': {
      const shifts = await prisma.cashRegisterShift.findMany({ where: { restaurantId, status: 'CLOSED', closedAt: range },
        include: { user: { select: { firstName: true, lastName: true } } }, orderBy: { closedAt: 'desc' } });
      columns = ['Closed', 'Cashier', 'Opening', 'Expected', 'Counted', 'Variance'];
      rows = shifts.map((s) => [s.closedAt ? dayKey(s.closedAt) : '', `${s.user.firstName} ${s.user.lastName}`,
        dec(s.openingCash), dec(s.expectedCash), dec(s.countedCash), dec(s.variance)]);
      break; }
    case 'expenses-by-category':
      columns = ['Category', 'Entries', 'Amount', 'Tax included'];
      rows = [...group(expenses, (e) => e.category.name).entries()].map(([k, es]) =>
        [k, es.length, sum(es, (e) => dec(e.amount)), sum(es, (e) => dec(e.taxAmount))]);
      break;
    case 'profit-loss':
      columns = ['Line', 'Amount (PKR)'];
      rows = [['Revenue (excl. tax)', pl.revenue], ['COGS (cost snapshots)', -pl.cogs],
        ['Gross profit', pl.grossProfit], ['Gross margin %', pl.grossMarginPercent],
        ['Food cost %', pl.foodCostPercent], ['Other income', pl.otherIncome],
        ['Operating expenses', -pl.operatingExpenses], ['Payroll expense (paid)', -pl.payrollExpense],
        ['Net profit', pl.netProfit], ['Memo: tax collected', pl.taxCollected],
        ['Memo: cash received', pl.cashReceived], ['Memo: receivables', pl.receivables],
        ['Memo: inventory purchases (invoices)', pl.inventoryPurchases]];
      break;
    case 'income-vs-expenses': {
      columns = ['Day', 'Income', 'Expenses', 'Net'];
      const relevant = txns.filter((t) => !['TRANSFER_IN', 'TRANSFER_OUT', 'DEPOSIT', 'WITHDRAWAL'].includes(t.type));
      rows = [...group(relevant, (t) => dayKey(t.date)).entries()].sort().map(([k, ts]) => {
        const inc = round2(ts.filter((t) => dec(t.amount) > 0).reduce((s, t) => s + dec(t.amount), 0));
        const out = round2(ts.filter((t) => dec(t.amount) < 0).reduce((s, t) => s + dec(t.amount), 0));
        return [k, inc, out, round2(inc + out)];
      });
      break; }
    case 'cash-flow':
      columns = ['Account', 'Type', 'Entries', 'Net amount'];
      rows = [...group(txns, (t) => `${t.account.name}|${t.type}`).entries()].map(([k, ts]) => {
        const [account, type] = k.split('|');
        return [account, type, ts.length, round2(ts.reduce((s, t) => s + dec(t.amount), 0))];
      });
      break;
    case 'receivables':
      columns = ['Order', 'Customer', 'Phone', 'Grand total', 'Paid (net)', 'Outstanding'];
      rows = sales.map((o) => ({ o, out: round2(dec(o.grandTotal) - paidNet(o)) })).filter((r) => r.out > 0.005)
        .map(({ o, out }) => [o.number, o.customerName, o.customerPhone, dec(o.grandTotal), paidNet(o), out]);
      break;
    case 'supplier-payables':
      columns = ['Supplier', 'Invoice', 'Due', 'Amount', 'Paid', 'Credits', 'Outstanding'];
      rows = invoices.map((i) => { const paid = round2(i.payments.reduce((s, p) => s + dec(p.amount), 0));
          const credits = round2(i.creditNotes.reduce((s, c) => s + dec(c.amount), 0));
          return [i.supplier.name, i.invoiceNumber, i.dueDate ? dayKey(i.dueDate) : '', dec(i.amount), paid, credits,
            round2(dec(i.amount) - paid - credits)] as (string | number)[]; })
        .filter((r) => Number(r[6]) > 0.005);
      break;
    case 'payroll-expense':
      columns = ['Employee', 'Period', 'Net payable', 'Paid at', 'Method'];
      rows = payrollLines.filter((l) => l.status === 'PAID').map((l) =>
        [`${l.employee.firstName} ${l.employee.lastName}`, `${dayKey(l.payrollRun.periodStart)} → ${dayKey(l.payrollRun.periodEnd)}`,
          dec(l.netPayable), l.paidAt ? dayKey(l.paidAt) : '', l.paymentMethod ?? '']);
      rows.push(['TOTAL', '', payrollExpense, '', '']);
      break;
    case 'tax-summary': {
      const inputTax = round2(sum(expenses, (e) => dec(e.taxAmount)) +
        invoices.filter((i) => i.invoiceDate >= f.from && i.invoiceDate <= f.to).reduce((s, i) => s + dec(i.taxAmount), 0));
      columns = ['Line', 'Amount (PKR)'];
      rows = [['Tax collected on sales', pl.taxCollected], ['Input tax (expenses + supplier invoices)', inputTax],
        ['Net tax payable (collected − input)', round2(pl.taxCollected - inputTax)]];
      break; }
    case 'food-cost':
      columns = ['Dish', 'Qty', 'Revenue', 'Cost', 'Margin', 'Food cost %'];
      rows = itemRows().sort((a, b) => b.revenue - a.revenue).map((r) =>
        [r.name, r.qty, r.revenue, r.cost, round2(r.revenue - r.cost), r.revenue ? round2((r.cost / r.revenue) * 100) : 0]);
      rows.push(['TOTAL', '', revenue, cogs, round2(revenue - cogs), pl.foodCostPercent]);
      break;
    case 'ingredient-consumption':
      columns = ['Ingredient', 'Code', 'Consumed qty', 'Unit', 'Cost'];
      rows = [...group(movements.filter((m) => m.type === 'SALE_CONSUMPTION'), (m) => m.inventoryItem.name).entries()]
        .map(([k, ms]) => [k, ms[0].inventoryItem.code, round2(Math.abs(ms.reduce((s, m) => s + dec(m.quantity), 0))),
          ms[0].unit, round2(ms.reduce((s, m) => s + Math.abs(dec(m.totalCost)), 0))]);
      break;
    case 'inventory-valuation': {
      const allMovements = await prisma.stockMovement.findMany({ where: { restaurantId } });
      const stock = new Map<string, number>();
      for (const m of allMovements) stock.set(m.inventoryItemId, (stock.get(m.inventoryItemId) ?? 0) + dec(m.quantity));
      columns = ['Item', 'Code', 'Stock', 'Unit', 'Avg cost', 'Value'];
      rows = items.map((i) => { const qty = round2(stock.get(i.id) ?? 0);
        return [i.name, i.code, qty, i.consumptionUnit, dec(i.averageCost), round2(qty * dec(i.averageCost))] as (string | number)[]; });
      rows.push(['TOTAL VALUE', '', '', '', '', round2(rows.reduce((s, r) => s + Number(r[5]), 0))]);
      break; }
    case 'stock-movements':
      columns = ['Date', 'Item', 'Type', 'Quantity', 'Unit', 'Total cost', 'Reason'];
      rows = movements.map((m) => [dayKey(m.createdAt), m.inventoryItem.name, m.type, dec(m.quantity), m.unit, dec(m.totalCost), m.reason ?? '']);
      break;
    case 'wastage':
      columns = ['Item', 'Reason', 'Quantity', 'Unit', 'Estimated cost'];
      rows = [...group(wastage, (w) => `${w.inventoryItem.name}|${w.reason}`).entries()].map(([k, ws]) => {
        const [item, reason] = k.split('|');
        return [item, reason, round2(ws.reduce((s, w) => s + dec(w.quantity), 0)), ws[0].unit,
          round2(ws.reduce((s, w) => s + dec(w.estimatedCost), 0))];
      });
      break;
    case 'expiry': {
      const soon = new Date(Date.now() + 30 * 864e5);
      columns = ['Item', 'Batch', 'Expiry', 'Remaining', 'Status'];
      rows = batches.filter((b) => b.expiryDate && b.expiryDate <= soon).map((b) =>
        [b.inventoryItem.name, b.batchCode, b.expiryDate ? dayKey(b.expiryDate) : '', dec(b.quantityRemaining),
          b.expiryDate && b.expiryDate < new Date() ? 'EXPIRED' : 'Expiring soon']);
      break; }
    case 'purchase-history':
      columns = ['PO', 'Supplier', 'Date', 'Status', 'Expected value'];
      rows = pos.map((p) => [p.number, p.supplier.name, dayKey(p.createdAt), p.status,
        round2(p.lines.reduce((s, l) => s + dec(l.quantity) * dec(l.expectedUnitCost), 0))]);
      break;
    case 'attendance':
      columns = ['Employee', 'Present', 'Absent', 'Late days', 'Worked hours', 'Overtime hours'];
      rows = [...group(attendance, (a) => `${a.employee.firstName} ${a.employee.lastName} (${a.employee.employeeCode})`).entries()]
        .map(([k, as]) => [k, as.filter((a) => a.status === 'PRESENT').length,
          as.filter((a) => a.status === 'ABSENT').length, as.filter((a) => a.lateMinutes > 0).length,
          round2(as.reduce((s, a) => s + a.workedMinutes, 0) / 60),
          round2(as.reduce((s, a) => s + a.overtimeMinutes, 0) / 60)]);
      break;
    case 'payroll':
      columns = ['Employee', 'Period', 'Basic', 'Allowances', 'Overtime pay', 'Deductions', 'Net payable', 'Status'];
      rows = payrollLines.map((l) => [`${l.employee.firstName} ${l.employee.lastName}`,
        `${dayKey(l.payrollRun.periodStart)} → ${dayKey(l.payrollRun.periodEnd)}`, dec(l.basicSalary),
        dec(l.allowances), dec(l.overtimePay), round2(dec(l.deductions) + dec(l.advances) + dec(l.unpaidLeaveDeduction)),
        dec(l.netPayable), l.status]);
      break;
    case 'reservations': {
      columns = ['Status', 'Count', 'Guests'];
      rows = [...group(reservations, (r) => r.status).entries()].map(([k, rs]) =>
        [k, rs.length, rs.reduce((s, r) => s + r.guestCount, 0)]);
      const noShow = reservations.filter((r) => r.status === 'NO_SHOW').length;
      const denom = reservations.filter((r) => ['COMPLETED', 'NO_SHOW', 'SEATED'].includes(r.status)).length;
      rows.push(['No-show rate %', denom ? round2((noShow / denom) * 100) : 0, '']);
      break; }
    case 'table-utilization':
      columns = ['Table', 'Capacity', 'Sessions', 'Occupied minutes', 'Guests'];
      rows = tables.map((t) => { const ss = sessions.filter((s) => s.tableId === t.id);
        const mins = ss.reduce((s, x) => s + Math.max(0, ((x.endedAt ?? new Date()).getTime() - x.startedAt.getTime()) / 60000), 0);
        return [t.number, t.capacity, ss.length, Math.round(mins), ss.reduce((s, x) => s + x.guestCount, 0)] as (string | number)[]; });
      break;
    case 'delivery-performance': {
      const delivery = orders.filter((o) => o.service === 'DELIVERY');
      columns = ['Status', 'Orders', 'Revenue', 'Avg order'];
      rows = [...group(delivery, (o) => o.status).entries()].map(([k, os]) =>
        [k, os.length, sum(os.filter(isSale), revenueOf), os.length ? round2(sum(os.filter(isSale), revenueOf) / os.length) : 0]);
      break; }
    case 'repeat-customers':
      columns = ['Customer', 'Phone', 'Orders', 'Spend (grand total)', 'Last order'];
      rows = [...group(sales, (o) => o.customerPhone).entries()].map(([phone, os]) =>
        [os[0].customerName, phone, os.length, sum(os, (o) => dec(o.grandTotal)),
          dayKey(os.reduce((a, b) => (a.createdAt > b.createdAt ? a : b)).createdAt)] as (string | number)[])
        .sort((a, b) => Number(b[2]) - Number(a[2]));
      break;
    default:
      columns = ['Metric', 'Value']; rows = [['Revenue', revenue]];
  }
  return { key: def.key, title: def.title, definition: def.definition, columns, rows,
    generatedAt: new Date().toISOString(), from: dayKey(f.from), to: dayKey(f.to) };
}

/** Dashboard chart data — real DB sales by day + service (§23). */
export async function dashboardFinance(restaurantId: string, days: number) {
  const to = new Date(); const from = new Date(to.getTime() - (days - 1) * 864e5);
  from.setUTCHours(0, 0, 0, 0);
  const orders = await prisma.order.findMany({ where: { restaurantId, createdAt: { gte: from, lte: to } },
    select: { createdAt: true, status: true, service: true, subtotal: true, discountTotal: true,
      serviceChargeTotal: true, deliveryFee: true, grandTotal: true } });
  const sales = orders.filter(isSale);
  const byDay = new Map<string, number>();
  for (let i = 0; i < days; i++) byDay.set(dayKey(new Date(from.getTime() + i * 864e5)), 0);
  for (const o of sales) byDay.set(dayKey(o.createdAt), round2((byDay.get(dayKey(o.createdAt)) ?? 0) + revenueOf(o)));
  const byService = [...group(sales, (o) => o.service).entries()]
    .map(([service, os]) => ({ service, orders: os.length, revenue: sum(os, revenueOf) }));
  return { from: dayKey(from), to: dayKey(to), generatedAt: new Date().toISOString(),
    series: [...byDay.entries()].map(([day, revenue]) => ({ day, revenue })),
    byService, totalRevenue: sum(sales, revenueOf), totalOrders: sales.length };
}
