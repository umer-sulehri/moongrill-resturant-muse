import { cookies } from 'next/headers';
export async function selectedBranchCookie(): Promise<string | null> {
  const jar = await cookies();
  return jar.get('mg_branch')?.value ?? null;
}
