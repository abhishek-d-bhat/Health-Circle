import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/session';
import PatientPortalClient from '@/components/patient/PatientPortalClient';

export default async function PatientPortalPage() {
  const user = await getSessionUser();
  if (!user) {
    redirect('/login?role=PATIENT');
  }
  if (user.role !== 'PATIENT') {
    redirect(user.role === 'DOCTOR' ? '/doctor' : '/admin');
  }

  return <PatientPortalClient user={user} />;
}
