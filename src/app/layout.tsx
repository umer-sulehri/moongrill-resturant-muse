import type { Metadata } from 'next';
import { DM_Sans, Forum } from 'next/font/google';
import '@/styles/globals.css';

const forum = Forum({ subsets: ['latin'], weight: '400', variable: '--font-forum', display: 'swap' });
const dmSans = DM_Sans({ subsets: ['latin'], variable: '--font-dm-sans', display: 'swap' });

export const metadata: Metadata = {
  title: 'Moon Grill — Amazing & Delicious Food',
  description: 'Moon Grill restaurant website and operations platform.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${forum.variable} ${dmSans.variable}`}>
      <body className="bg-smoky-1 text-white antialiased">{children}</body>
    </html>
  );
}
