import type { Metadata } from 'next';
import { Fraunces, Plus_Jakarta_Sans } from 'next/font/google';
import '@/styles/globals.css';

const forum = Fraunces({ subsets: ['latin'], variable: '--font-fraunces', display: 'swap' });
const dmSans = Plus_Jakarta_Sans({ subsets: ['latin'], variable: '--font-jakarta', display: 'swap' });

export const metadata: Metadata = {
  title: 'Moon Grill — Amazing & Delicious Food',
  description: 'Moon Grill restaurant website and operations platform.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${forum.variable} ${dmSans.variable}`}>
      <body className="bg-[#fffbf5] text-neutral-900 antialiased">{children}</body>
    </html>
  );
}
