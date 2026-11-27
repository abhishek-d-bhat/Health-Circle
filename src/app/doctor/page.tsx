import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/session';
import DoctorPortalClient from '@/components/doctor/DoctorPortalClient';

export default async function DoctorPortalPage() {
  const user = await getSessionUser();
  if (!user) {
    redirect('/login?role=DOCTOR');
  }
  if (user.role !== 'DOCTOR') {
    redirect('/admin');
  }

  return <DoctorPortalClient user={user} />;
}
