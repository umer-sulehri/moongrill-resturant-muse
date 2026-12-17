'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { cartCount } from '@/lib/cart';

export default function CartLink() {
  const [count, setCount] = useState(0);
  useEffect(() => {
    const update = () => setCount(cartCount());
    update();
    window.addEventListener('mg-cart', update);
    window.addEventListener('storage', update);
    return () => { window.removeEventListener('mg-cart', update); window.removeEventListener('storage', update); };
  }, []);
  return (
    <Link href="/cart" className="relative text-sm uppercase tracking-widest hover:text-gold transition" aria-label={`Cart, ${count} items`}>
      Cart{count > 0 && <span className="ml-1.5 rounded-full bg-gold px-1.5 py-0.5 text-[11px] font-bold text-black">{count}</span>}
    </Link>
  );
}
