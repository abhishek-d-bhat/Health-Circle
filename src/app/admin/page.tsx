import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/session';
import PharmacyAdminPortalClient from '@/components/admin/PharmacyAdminPortalClient';

export default async function PharmacyAdminPage() {
  const user = await getSessionUser();
  if (!user) {
    redirect('/login?role=PHARMACY_ADMIN');
  }
  if (user.role !== 'PHARMACY_ADMIN') {
    redirect('/doctor');
  }

  return <PharmacyAdminPortalClient user={user} />;
}
