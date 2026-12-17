'use client';
import { useRef, useState } from 'react';
import { saveTablePosition } from '@/app/admin/tables-actions';

export type PlanTable = { id: string; number: string; capacity: number; shape: string; status: string;
  posX: number; posY: number; width: number; height: number; rotation: number; section: string | null; merged: boolean };
const COLORS: Record<string, string> = {
  AVAILABLE: 'bg-green-100 border-green-500 text-green-900', RESERVED: 'bg-amber-100 border-amber-500 text-amber-900',
  SEATED: 'bg-red-100 border-red-500 text-red-900', WAITING_ORDER: 'bg-orange-100 border-orange-500 text-orange-900',
  ORDERING: 'bg-orange-100 border-orange-500 text-orange-900', SERVING: 'bg-purple-100 border-purple-500 text-purple-900',
  BILL_REQUESTED: 'bg-blue-100 border-blue-500 text-blue-900', PAYMENT_PENDING: 'bg-blue-100 border-blue-500 text-blue-900',
  CLEANING: 'bg-cyan-100 border-cyan-500 text-cyan-900', UNAVAILABLE: 'bg-neutral-200 border-neutral-400 text-neutral-500',
};

/** Visual floor plan with drag-and-drop placement (§10.2). Positions persist via server action. */
export default function FloorPlan({ tables, canManage }: { tables: PlanTable[]; canManage: boolean }) {
  const [items, setItems] = useState(tables);
  const [zoom, setZoom] = useState(1);
  const [section, setSection] = useState('');
  const drag = useRef<{ id: string; dx: number; dy: number } | null>(null);
  const sections = [...new Set(tables.map((t) => t.section).filter(Boolean))] as string[];
  const visible = section ? items.filter((t) => t.section === section) : items;
  const overlap = (a: PlanTable) => items.some((b) => b.id !== a.id
    && a.posX < b.posX + b.width && b.posX < a.posX + a.width && a.posY < b.posY + b.height && b.posY < a.posY + a.height);

  function onPointerDown(e: React.PointerEvent, t: PlanTable) {
    if (!canManage) return;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { id: t.id, dx: e.clientX / zoom - t.posX, dy: e.clientY / zoom - t.posY };
  }
  function onPointerMove(e: React.PointerEvent) {
    if (!drag.current) return;
    const { id, dx, dy } = drag.current;
    setItems((prev) => prev.map((t) => t.id === id
      ? { ...t, posX: Math.max(0, e.clientX / zoom - dx), posY: Math.max(0, e.clientY / zoom - dy) } : t));
  }
  async function onPointerUp() {
    if (!drag.current) return;
    const t = items.find((x) => x.id === drag.current!.id);
    drag.current = null;
    if (t) await saveTablePosition(t.id, t.posX, t.posY);
  }
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-3 text-sm">
        <label>Section
          <select value={section} onChange={(e) => setSection(e.target.value)} className="ml-2 rounded border border-neutral-300 px-2 py-1">
            <option value="">All sections</option>
            {sections.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </label>
        <span className="flex items-center gap-1">Zoom
          <button type="button" onClick={() => setZoom((z) => Math.max(0.5, z - 0.1))} className="rounded border border-neutral-300 px-2">−</button>
          <span>{Math.round(zoom * 100)}%</span>
          <button type="button" onClick={() => setZoom((z) => Math.min(2, z + 0.1))} className="rounded border border-neutral-300 px-2">+</button>
        </span>
        {canManage && <span className="text-neutral-500">Drag tables to arrange the floor — positions save automatically.</span>}
      </div>
      <div className="mb-3 flex flex-wrap gap-2 text-xs">
        {Object.keys(COLORS).map((s) => (
          <span key={s} className={`rounded border px-2 py-0.5 ${COLORS[s]}`}>{s.replace(/_/g, ' ')}</span>
        ))}
      </div>
      <div className="relative h-[560px] overflow-auto rounded-xl border border-neutral-300 bg-[radial-gradient(circle,#e5e5e5_1px,transparent_1px)] [background-size:24px_24px]"
        onPointerMove={onPointerMove} onPointerUp={onPointerUp}>
        <div className="relative h-full w-full origin-top-left" style={{ transform: `scale(${zoom})` }}>
          {visible.map((t) => (
            <div key={t.id} role="button" aria-label={`Table ${t.number}, seats ${t.capacity}, ${t.status}`}
              onPointerDown={(e) => onPointerDown(e, t)}
              className={`absolute flex select-none flex-col items-center justify-center border-2 text-center shadow-sm ${COLORS[t.status] ?? COLORS.AVAILABLE} ${t.shape === 'ROUND' ? 'rounded-full' : 'rounded-lg'} ${canManage ? 'cursor-grab active:cursor-grabbing' : ''} ${overlap(t) ? 'outline outline-2 outline-red-500' : ''}`}
              style={{ left: t.posX, top: t.posY, width: t.width, height: t.height, transform: `rotate(${t.rotation}deg)`, touchAction: 'none' }}>
              <span className="font-bold leading-none">{t.number}</span>
              <span className="text-[11px] leading-tight">{t.capacity} seats</span>
              <span className="text-[10px] uppercase leading-tight">{t.status.replace(/_/g, ' ')}</span>
              {t.merged && <span className="text-[10px] font-semibold">merged</span>}
              {overlap(t) && <span className="text-[10px] font-semibold text-red-700">overlap!</span>}
            </div>
          ))}
          {visible.length === 0 && <p className="p-6 text-sm text-neutral-500">No tables in this view yet — add tables below.</p>}
        </div>
      </div>
    </div>
  );
}
