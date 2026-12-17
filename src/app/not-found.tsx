import Link from 'next/link';

export default function NotFound() {
  return (
    <main style={{ padding: '4rem 1.5rem', textAlign: 'center' }}>
      <h1>Page not found</h1>
      <p>The page you are looking for does not exist or has moved.</p>
      <p style={{ marginTop: '1rem' }}>
        <Link href="/">Back to Moon Grill home</Link>
      </p>
    </main>
  );
}
