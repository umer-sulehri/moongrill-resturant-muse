import { describe, expect, it } from 'vitest';
import { sniffFileType } from '@/lib/uploads';
import { checkRateLimit } from '@/lib/rate-limit';
import { validateEnv } from '@/lib/env';

describe('Phase 12 security helpers', () => {
  it('sniffs real image/PDF signatures and rejects spoofed content', () => {
    expect(sniffFileType(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0]))).toBe('jpg');
    expect(sniffFileType(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe('png');
    expect(sniffFileType(Buffer.from('%PDF-1.7 rest'))).toBe('pdf');
    expect(sniffFileType(Buffer.from('GIF89a....'))).toBe('gif');
    expect(sniffFileType(Buffer.from('<html><script>'))).toBeNull();
    expect(sniffFileType(Buffer.from('MZ\x90\x00 executable'))).toBeNull();
  });
  it('rate limiter allows up to limit then blocks, per key', () => {
    const key = `test-${Date.now()}`;
    expect(checkRateLimit(key, 3, 60_000)).toBe(true);
    expect(checkRateLimit(key, 3, 60_000)).toBe(true);
    expect(checkRateLimit(key, 3, 60_000)).toBe(true);
    expect(checkRateLimit(key, 3, 60_000)).toBe(false);
    expect(checkRateLimit(`${key}-other`, 3, 60_000)).toBe(true);
  });
  it('env validation warns in dev, throws in production on bad config', () => {
    const saved = { ...process.env };
    (process.env as Record<string,string>).NODE_ENV = 'production';
    process.env.DATABASE_URL = 'mysql://nope';
    process.env.AUTH_SECRET = 'short';
    expect(() => validateEnv()).toThrow(/DATABASE_URL/);
    process.env.DATABASE_URL = 'postgresql://u:p@host:5432/db';
    process.env.AUTH_SECRET = 'x'.repeat(40);
    process.env.NEXT_PUBLIC_APP_URL = 'https://example.com';
    delete process.env.SEED_ADMIN_PASSWORD;
    expect(() => validateEnv()).not.toThrow();
    Object.assign(process.env, saved);
  });
});
