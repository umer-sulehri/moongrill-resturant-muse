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
      Cart{count > 0 && <span className="ml-1.5 rounded-full bg-gold px-1.5 py-0.5 text-[11px] font-bold text-white">{count}</span>}
    </Link>
  );
}

export function MobileBottomBar() {
  const [count, setCount] = useState(0);
  useEffect(() => {
    const update = () => setCount(cartCount());
    update();
    window.addEventListener('mg-cart', update);
    window.addEventListener('storage', update);
    return () => { window.removeEventListener('mg-cart', update); window.removeEventListener('storage', update); };
  }, []);
  const item = 'flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold text-neutral-600';
  return (
    <nav aria-label="Quick navigation" className="fixed inset-x-3 bottom-3 z-50 grid grid-cols-4 rounded-full border border-orange-100 bg-white/95 px-2 shadow-[0_16px_45px_rgba(67,20,7,0.18)] backdrop-blur lg:hidden">
      <Link href="/" className={item}>⌂<span>Home</span></Link>
      <Link href="/menu" className={item}>☰<span>Menu</span></Link>
      <Link href="/cart" className={`${item} relative text-[#c2410c]`}>🛒<span>Cart{count > 0 ? ` (${count})` : ''}</span></Link>
      <Link href="/account" className={item}>◉<span>Account</span></Link>
    </nav>
  );
}
