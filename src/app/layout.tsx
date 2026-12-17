import type { Metadata } from 'next';
import '@/styles/globals.css';
export const metadata: Metadata = { title: 'Moon Grill — Restaurant Management System', description: 'Moon Grill restaurant website and operations platform.' };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (<html lang="en"><body className="bg-smoky-1 text-white antialiased">{children}</body></html>);
}
