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
    <section className="relative flex min-h-[78vh] items-center overflow-hidden" aria-label="Featured">
      {slide.imagePath && (
        <Image key={slide.id} src={slide.imagePath} alt={slide.title} fill priority sizes="100vw" className="object-cover opacity-55" />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-smoky-1 via-transparent to-smoky-1/60" />
      <div className="relative mx-auto w-full max-w-7xl px-4 py-24 text-center">
        {slide.subtitle && <p className="text-sm uppercase tracking-[0.4em] text-gold">{slide.subtitle}</p>}
        <h1 className="font-display mx-auto mt-5 max-w-3xl text-5xl leading-tight sm:text-6xl lg:text-7xl">{slide.title}</h1>
        {slide.description && <p className="mx-auto mt-5 max-w-xl text-quick-silver">{slide.description}</p>}
        {slide.ctaLabel && slide.ctaHref && (
          <Link href={slide.ctaHref} className="mt-9 inline-block rounded-sm bg-gold px-8 py-3.5 text-sm font-semibold uppercase tracking-widest text-black hover:bg-gold-dark transition">
            {slide.ctaLabel}
          </Link>
        )}
        {slides.length > 1 && (
          <div className="mt-12 flex items-center justify-center gap-3">
            <button aria-label="Previous slide" onClick={() => setIndex((index - 1 + slides.length) % slides.length)} className="rounded-full border border-white/30 px-3 py-1 hover:border-gold hover:text-gold">‹</button>
            {slides.map((s, i) => (
              <button key={s.id} aria-label={`Go to slide ${i + 1}`} onClick={() => setIndex(i)}
                className={`h-2.5 w-2.5 rotate-45 border border-gold ${i === index ? 'bg-gold' : 'bg-transparent'}`} />
            ))}
            <button aria-label="Next slide" onClick={() => setIndex((index + 1) % slides.length)} className="rounded-full border border-white/30 px-3 py-1 hover:border-gold hover:text-gold">›</button>
          </div>
        )}
      </div>
    </section>
  );
}
