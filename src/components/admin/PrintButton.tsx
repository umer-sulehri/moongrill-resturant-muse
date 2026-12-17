'use client';
export default function PrintButton() {
  return <button type="button" onClick={() => window.print()}
    className="rounded bg-neutral-900 px-4 py-2 text-sm text-white">Print receipt</button>;
}
