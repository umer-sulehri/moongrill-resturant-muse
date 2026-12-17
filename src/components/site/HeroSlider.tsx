'use client';
import Image from '@/components/site/SafeImage';
import Link from 'next/link';
import { useEffect, useState } from 'react';

export type HeroSlideData = {
  id: string; subtitle: string | null; title: string; description: string | null;
  imagePath: string | null; ctaLabel: string | null; ctaHref: string | null;
};

export default function HeroSlider({ slides }: { slides: HeroSlideData[] }) {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (slides.length < 2) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = setInterval(() => setIndex((i) => (i + 1) % slides.length), 6000);
    return () => clearInterval(t);
  }, [slides.length]);
  if (slides.length === 0) return null;
  const slide = slides[index];
  return (
    <section className="relative flex min-h-[72vh] items-center overflow-hidden bg-gradient-to-br from-white via-[#fff7ed] to-[#ffedd5]" aria-label="Featured">
      {slide.imagePath && (
        <Image key={slide.id} src={slide.imagePath} alt={slide.title} fill priority sizes="100vw" className="object-cover opacity-25" />
      )}
      <div className="absolute inset-0 bg-gradient-to-r from-white via-white/85 to-transparent" />
      <div className="relative mx-auto w-full max-w-7xl px-4 py-20 text-left">
        {slide.subtitle && <p className="text-sm uppercase tracking-[0.4em] text-gold">{slide.subtitle}</p>}
        <h1 className="font-display mt-5 max-w-3xl text-5xl font-semibold leading-[1.05] text-[#431407] sm:text-6xl lg:text-7xl">{slide.title}</h1>
        {slide.description && <p className="mt-5 max-w-xl text-lg text-neutral-600">{slide.description}</p>}
        {slide.ctaLabel && slide.ctaHref && (
          <Link href={slide.ctaHref} className="mt-9 inline-block rounded-full bg-gold px-8 py-3.5 text-sm font-semibold uppercase tracking-widest text-white hover:bg-gold-dark transition">
            {slide.ctaLabel}
          </Link>
        )}
        {slides.length > 1 && (
          <div className="mt-12 flex items-center gap-3">
            <button aria-label="Previous slide" onClick={() => setIndex((index - 1 + slides.length) % slides.length)} className="rounded-full border border-orange-200 px-3 py-1 hover:border-gold hover:text-gold">‹</button>
            {slides.map((s, i) => (
              <button key={s.id} aria-label={`Go to slide ${i + 1}`} onClick={() => setIndex(i)}
                className={`h-2.5 w-2.5 rotate-45 border border-gold ${i === index ? 'bg-gold' : 'bg-transparent'}`} />
            ))}
            <button aria-label="Next slide" onClick={() => setIndex((index + 1) % slides.length)} className="rounded-full border border-orange-200 px-3 py-1 hover:border-gold hover:text-gold">›</button>
          </div>
        )}
      </div>
    </section>
  );
}
