'use client';

import { Suspense, useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  AlertCircle,
  ArrowLeft,
  Boxes,
  HeartPulse,
  Stethoscope,
  UserCheck,
} from 'lucide-react';
import type { DoctorDirectoryItem, UserRole } from '@/lib/types';

function SignupFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rParam = searchParams.get('role');
  const initialRole: UserRole =
    rParam === 'PHARMACY_ADMIN'
      ? 'PHARMACY_ADMIN'
      : rParam === 'PATIENT'
      ? 'PATIENT'
      : 'DOCTOR';

  const [role, setRole] = useState<UserRole>(initialRole);
  const [doctors, setDoctors] = useState<DoctorDirectoryItem[]>([]);

  // Shared fields
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');

  // Staff fields
  const [department, setDepartment] = useState(
    'Internal Medicine & Chronic Care'
  );
  const [subRole, setSubRole] = useState('Attending Physician');
  const [licenseId, setLicenseId] = useState('');

  // Patient fields
  const [dateOfBirth, setDateOfBirth] = useState('1992-05-15');
  const [gender, setGender] = useState('Female');
  const [bloodGroup, setBloodGroup] = useState('O+');
  const [primaryDoctorId, setPrimaryDoctorId] = useState<number>(0);
  const [allergies, setAllergies] = useState('None known');

  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetch('/api/auth/signup')
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data.doctors) && data.doctors.length > 0) {
          setDoctors(data.doctors);
          setPrimaryDoctorId(data.doctors[0].id);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const r = searchParams.get('role');
    if (r === 'PHARMACY_ADMIN' || r === 'DOCTOR' || r === 'PATIENT') {
      switchRole(r);
    }
  }, [searchParams]);

  function switchRole(nextRole: UserRole) {
    setRole(nextRole);
    setError('');
    if (nextRole === 'DOCTOR') {
      setDepartment('Internal Medicine & Chronic Care');
      setSubRole('Attending Physician');
    } else if (nextRole === 'PHARMACY_ADMIN') {
      setDepartment('Central Hospital Pharmacy');
      setSubRole('Inventory Pharmacist');
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const res = await fetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          full_name: fullName,
          email,
          phone,
          password,
          role,
          department,
          sub_role: subRole,
          license_or_staff_id: licenseId,
          date_of_birth: dateOfBirth,
          gender,
          blood_group: bloodGroup,
          primary_doctor_id: primaryDoctorId || undefined,
          allergies,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Registration failed.');
        setLoading(false);
        return;
      }
      const target =
        data.user.role === 'DOCTOR'
          ? '/doctor'
          : data.user.role === 'PHARMACY_ADMIN'
          ? '/admin'
          : '/patient';
      router.push(target);
      router.refresh();
    } catch {
      setError('Network error while creating account.');
      setLoading(false);
    }
  }

  const accentBadge =
    role === 'DOCTOR'
      ? 'bg-teal-600'
      : role === 'PHARMACY_ADMIN'
      ? 'bg-indigo-600'
      : 'bg-sky-600';

  const accentBtn =
    role === 'DOCTOR'
      ? 'bg-teal-600 hover:bg-teal-700'
      : role === 'PHARMACY_ADMIN'
      ? 'bg-indigo-600 hover:bg-indigo-700'
      : 'bg-sky-600 hover:bg-sky-700';

  return (
    <div className="w-full max-w-lg">
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800 mb-6 transition"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Health-Circle Home
      </Link>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-7">
        <div className="flex items-center gap-3 mb-6">
          <div
            className={`h-10 w-10 rounded-xl flex items-center justify-center text-white ${accentBadge}`}
          >
            <HeartPulse className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              Create Health-Circle Account
            </h1>
            <p className="text-xs text-slate-500">
              Register as a Doctor, Pharmacy Administrator, or Patient
            </p>
          </div>
        </div>

        {/* 3-Role Selector */}
        <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-100 mb-6">
          <button
            type="button"
            onClick={() => switchRole('DOCTOR')}
            className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-semibold transition ${
              role === 'DOCTOR'
                ? 'bg-white text-teal-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Stethoscope className="h-3.5 w-3.5" />
            Doctor
          </button>
          <button
            type="button"
            onClick={() => switchRole('PHARMACY_ADMIN')}
            className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-semibold transition ${
              role === 'PHARMACY_ADMIN'
                ? 'bg-white text-indigo-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Boxes className="h-3.5 w-3.5" />
            Admin
          </button>
          <button
            type="button"
            onClick={() => switchRole('PATIENT')}
            className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-semibold transition ${
              role === 'PATIENT'
                ? 'bg-white text-sky-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <UserCheck className="h-3.5 w-3.5" />
            Patient
          </button>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-2.5 text-xs text-rose-700">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Full Name *
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder={
                  role === 'DOCTOR'
                    ? 'Dr. Kavita Rao'
                    : role === 'PHARMACY_ADMIN'
                    ? 'Suresh Menon'
                    : 'Arjun Nair'
                }
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Phone Number {role === 'PATIENT' ? '* (For SMS Alerts)' : ''}
              </label>
              <input
                type="tel"
                required={role === 'PATIENT'}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91-98450-12345"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 focus:outline-none"
              />
            </div>
          </div>

          {role === 'PATIENT' ? (
            <>
              <div className="grid sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Date of Birth *
                  </label>
                  <input
                    type="date"
                    required
                    value={dateOfBirth}
                    onChange={(e) => setDateOfBirth(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Gender
                  </label>
                  <select
                    value={gender}
                    onChange={(e) => setGender(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white"
                  >
                    <option>Female</option>
                    <option>Male</option>
                    <option>Other</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Blood Group
                  </label>
                  <select
                    value={bloodGroup}
                    onChange={(e) => setBloodGroup(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white"
                  >
                    {['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'].map(
                      (bg) => (
                        <option key={bg}>{bg}</option>
                      )
                    )}
                  </select>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Respective Primary Doctor
                  </label>
                  <select
                    value={primaryDoctorId}
                    onChange={(e) => setPrimaryDoctorId(Number(e.target.value))}
                    className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-300 bg-white"
                  >
                    {doctors.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.full_name} ({d.department})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Known Drug Allergies
                  </label>
                  <input
                    type="text"
                    value={allergies}
                    onChange={(e) => setAllergies(e.target.value)}
                    placeholder="None known"
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300"
                  />
                </div>
              </div>
            </>
          ) : (
            <div className="grid sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {role === 'DOCTOR' ? 'Designation' : 'Admin Role'}
                </label>
                {role === 'DOCTOR' ? (
                  <select
                    value={subRole}
                    onChange={(e) => setSubRole(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-300 bg-white"
                  >
                    <option value="Attending Physician">
                      Attending Physician
                    </option>
                    <option value="Senior Consultant">Senior Consultant</option>
                    <option value="Resident Doctor">Resident Doctor</option>
                  </select>
                ) : (
                  <select
                    value={subRole}
                    onChange={(e) => setSubRole(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-300 bg-white"
                  >
                    <option value="Inventory Pharmacist">
                      Inventory Pharmacist
                    </option>
                    <option value="Pharmacy Supply Chain Manager">
                      Pharmacy Supply Chain Manager
                    </option>
                    <option value="Hospital Operations Admin">
                      Hospital Operations Admin
                    </option>
                  </select>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Department
                </label>
                {role === 'DOCTOR' ? (
                  <select
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-300 bg-white"
                  >
                    <option value="Internal Medicine & Chronic Care">
                      Internal Medicine
                    </option>
                    <option value="Cardiology & Metabolic Care">
                      Cardiology
                    </option>
                    <option value="Pulmonology & Respiratory">
                      Pulmonology
                    </option>
                    <option value="Endocrinology & Diabetes">
                      Endocrinology
                    </option>
                  </select>
                ) : (
                  <select
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-300 bg-white"
                  >
                    <option value="Central Hospital Pharmacy">
                      Central Pharmacy
                    </option>
                    <option value="Pharmacy Supply Chain & Procurement">
                      Supply Chain
                    </option>
                    <option value="OPD Appointments & Pharmacy Desk">
                      OPD &amp; Pharmacy Desk
                    </option>
                  </select>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Reg / Staff ID
                </label>
                <input
                  type="text"
                  value={licenseId}
                  onChange={(e) => setLicenseId(e.target.value)}
                  placeholder={role === 'DOCTOR' ? 'MCI-60112' : 'PCI-3091'}
                  className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-300"
                />
              </div>
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Email Address * {role === 'PATIENT' ? '(For Email Alerts)' : ''}
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Password * (min 6 chars)
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Create a password"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className={`w-full py-2.5 px-4 rounded-xl text-white font-semibold text-sm transition disabled:opacity-60 ${accentBtn}`}
          >
            {loading
              ? 'Creating account...'
              : `Create ${
                  role === 'DOCTOR'
                    ? 'Doctor'
                    : role === 'PHARMACY_ADMIN'
                    ? 'Administrator'
                    : 'Patient'
                } Account`}
          </button>
        </form>

        <p className="mt-5 text-center text-xs text-slate-500">
          Already registered?{' '}
          <Link
            href={`/login?role=${role}`}
            className="font-semibold text-slate-800 hover:underline"
          >
            Sign in here
          </Link>
        </p>
      </div>
    </div>
  );
}

export default function SignupPage() {
  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center px-4 py-10">
      <Suspense
        fallback={
          <div className="text-sm text-slate-500">Loading registration...</div>
        }
      >
        <SignupFormContent />
      </Suspense>
    </div>
  );
}
