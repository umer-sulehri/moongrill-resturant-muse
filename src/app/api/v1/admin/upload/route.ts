import { randomUUID } from 'crypto';
import { mkdir, writeFile } from 'fs/promises';
import path from 'path';
import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser, hasPermission } from '@/lib/auth/session';
import { sniffFileType } from '@/lib/uploads';

const ALLOWED: Record<string, string> = {
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif',
};
const MAX_BYTES = 5 * 1024 * 1024;

/** Local image upload for CMS/menu (Phase 2). Validated type + size; stored in public/uploads. */
export async function POST(req: NextRequest) {
  const user = await getCurrentUser(req);
  if (!user) return NextResponse.json({ error: 'Not signed in.' }, { status: 401 });
  if (!hasPermission(user, 'website.publish') && !hasPermission(user, 'menu.manage')) {
    return NextResponse.json({ error: 'You do not have permission to upload images.' }, { status: 403 });
  }
  const form = await req.formData().catch(() => null);
  const file = form?.get('file');
  if (!(file instanceof File)) return NextResponse.json({ error: 'No file provided.' }, { status: 400 });
  if (!ALLOWED[file.type]) return NextResponse.json({ error: 'Only JPG, PNG, WebP or GIF images are allowed.' }, { status: 400 });
  if (file.size === 0 || file.size > MAX_BYTES) {
    return NextResponse.json({ error: 'Image must be between 1 byte and 5 MB.' }, { status: 400 });
  }
  const bytes = Buffer.from(await file.arrayBuffer());
  const sniffed = sniffFileType(bytes);
  if (!sniffed || sniffed === 'pdf') return NextResponse.json({ error: 'File content is not a valid image.' }, { status: 400 });
  const dir = path.join(process.cwd(), 'public', 'uploads');
  await mkdir(dir, { recursive: true });
  const name = `${randomUUID()}.${sniffed}`;
  await writeFile(path.join(dir, name), bytes);
  return NextResponse.json({ ok: true, path: `/uploads/${name}` });
}
