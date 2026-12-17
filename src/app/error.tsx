'use client';

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main style={{ padding: '4rem 1.5rem', textAlign: 'center' }}>
      <h1>Something went wrong</h1>
      <p>Please try again. If the problem continues, contact the restaurant.</p>
      <button type="button" onClick={reset} style={{ marginTop: '1rem', padding: '0.6rem 1.4rem', cursor: 'pointer' }}>
        Try again
      </button>
    </main>
  );
}
