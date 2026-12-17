import { readFile } from 'fs/promises';
import path from 'path';
import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser, hasPermission } from '@/lib/auth/session';
import { prisma } from '@/lib/db/prisma';
import { assertBranchAccess } from '@/server/branches';
// Staff-only receipt file access; receipts are never in public/.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser(_req);
  if (!user) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 });
  if (!hasPermission(user, 'orders.view')) return NextResponse.json({ error: 'Missing permission: orders.view' }, { status: 403 });
  const { id } = await params;
  const receipt = await prisma.paymentReceipt.findUnique({ where: { id }, include: { order: true } });
  if (!receipt) return NextResponse.json({ error: 'Receipt not found.' }, { status: 404 });
  try { await assertBranchAccess(user, receipt.order?.branchId ?? receipt.branchId); }
  catch { return NextResponse.json({ error: 'No access to this branch.' }, { status: 403 }); }
  const bytes = await readFile(path.join(process.cwd(), 'uploads-private', 'receipts', path.basename(receipt.storedPath)));
  return new NextResponse(new Uint8Array(bytes), { headers: {
    'Content-Type': receipt.mimeType, 'Content-Disposition': `inline; filename="${receipt.fileName.replace(/"/g, '')}"`,
    'Cache-Control': 'private, no-store' } });
}
