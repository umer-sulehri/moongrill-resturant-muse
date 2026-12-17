'use client';
import Link from 'next/link';
import { useState } from 'react';
export default function MobileNav({ items }: { items: { label: string; href: string }[] }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="lg:hidden">
      <button aria-expanded={open} aria-label="Toggle navigation" onClick={() => setOpen(!open)}
        className="rounded border border-orange-200 px-3 py-2 text-sm uppercase tracking-widest">Menu</button>
      {open && (
        <nav aria-label="Mobile" className="absolute inset-x-0 top-full border-b border-orange-100 bg-smoky-1 px-4 py-4">
          {items.map((i) => (
            <Link key={i.href} href={i.href} onClick={() => setOpen(false)}
              className="block py-2.5 text-sm uppercase tracking-widest hover:text-gold">{i.label}</Link>
          ))}
        </nav>
      )}
    </div>
  );
}
