import { NextRequest, NextResponse } from 'next/server';
import { storeReceipt } from '@/server/branches';
import { guardPublicPost } from '@/lib/rate-limit';
export async function POST(req: NextRequest) {
  const limited = guardPublicPost(req, 'receipt', 20); if (limited) return limited;
  try {
    const fd = await req.formData();
    const file = fd.get('file');
    if (!(file instanceof File)) return NextResponse.json({ error: 'Receipt file is required.' }, { status: 400 });
    const bytes = Buffer.from(await file.arrayBuffer());
    const { token } = await storeReceipt({
      branchId: String(fd.get('branchId') ?? '') || null,
      method: String(fd.get('method') ?? ''),
      fileName: file.name, mimeType: file.type, bytes,
      transactionReference: String(fd.get('transactionReference') ?? '') || null,
      customerPhone: String(fd.get('customerPhone') ?? '') || null });
    return NextResponse.json({ ok: true, token });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Upload failed.' }, { status: 400 });
  }
}
