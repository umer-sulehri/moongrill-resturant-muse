'use client';
import { useState } from 'react';

/** Image path text field + validated local upload (POST /api/v1/admin/upload). */
export default function ImageField({ name, label, defaultValue }: { name: string; label: string; defaultValue?: string }) {
  const [value, setValue] = useState(defaultValue ?? '');
  const [msg, setMsg] = useState('');
  async function upload(file: File) {
    setMsg('Uploading…');
    const fd = new FormData(); fd.append('file', file);
    const res = await fetch('/api/v1/admin/upload', { method: 'POST', body: fd });
    const d = await res.json().catch(() => ({}));
    if (res.ok) { setValue(d.path); setMsg('Uploaded. Save the form to apply.'); }
    else setMsg(d.error ?? 'Upload failed.');
  }
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium">{label}</span>
      <span className="flex gap-2">
        <input name={name} value={value} onChange={(e) => setValue(e.target.value)} placeholder="/assets/… or /uploads/…"
          className="w-full rounded border border-neutral-300 px-3 py-2" />
        <span className="shrink-0 cursor-pointer rounded border border-neutral-300 px-3 py-2 hover:bg-neutral-100">
          Upload
          <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="hidden"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); }} />
        </span>
      </span>
      {msg && <span className="mt-1 block text-xs text-neutral-500">{msg}</span>}
    </label>
  );
}
