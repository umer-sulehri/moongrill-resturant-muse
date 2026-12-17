/**
 * Fail-fast environment validation (Phase 12).
 * Called from instrumentation.register() at server startup so a misconfigured
 * production deploy crashes immediately with a clear message instead of
 * failing obscurely on the first request. Development only warns, so local
 * setup from .env.example keeps working.
 */
export function validateEnv(): void {
  const problems: string[] = [];
  const isProd = process.env.NODE_ENV === 'production';

  const db = process.env.DATABASE_URL ?? '';
  if (!db) problems.push('DATABASE_URL is not set');
  else if (!/^postgres(ql)?:\/\//.test(db)) problems.push('DATABASE_URL must be a postgresql:// URL');

  const secret = process.env.AUTH_SECRET ?? '';
  if (!secret) problems.push('AUTH_SECRET is not set');
  else if (isProd && secret.length < 32) problems.push('AUTH_SECRET must be at least 32 characters in production');
  else if (isProd && /change|replace|example|dev-secret/i.test(secret)) problems.push('AUTH_SECRET still looks like a placeholder');

  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? '';
  if (appUrl && !/^https?:\/\//.test(appUrl)) problems.push('NEXT_PUBLIC_APP_URL must start with http:// or https://');
  if (isProd && appUrl.startsWith('http://') && !appUrl.includes('localhost')) {
    problems.push('NEXT_PUBLIC_APP_URL should be https:// in production');
  }

  if (isProd && process.env.SEED_ADMIN_PASSWORD === 'ChangeMe123!') {
    problems.push('SEED_ADMIN_PASSWORD is still the documented default — change it and the seeded admin password');
  }

  if (problems.length === 0) return;
  const msg = `[env] Configuration problems:\n- ${problems.join('\n- ')}`;
  if (isProd) throw new Error(msg);
  console.warn(`${msg}\n[env] (development: continuing)`);
}
