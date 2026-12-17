import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth/session';
import AdminShell from '@/components/admin/AdminShell';
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=/admin/dashboard');
  return <AdminShell userName={`${user.firstName} ${user.lastName}`} roles={user.roles} permissions={[...user.permissions]}>{children}</AdminShell>;
}
