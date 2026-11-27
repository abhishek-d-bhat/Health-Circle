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
} from 'lucide-react';
import type { UserRole } from '@/lib/types';

function SignupFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialRole =
    searchParams.get('role') === 'PHARMACY_ADMIN' ? 'PHARMACY_ADMIN' : 'DOCTOR';

  const [role, setRole] = useState<UserRole>(initialRole);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [department, setDepartment] = useState('Internal Medicine & Chronic Care');
  const [subRole, setSubRole] = useState('Attending Physician');
  const [licenseId, setLicenseId] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const r = searchParams.get('role');
    if (r === 'PHARMACY_ADMIN') {
      setRole('PHARMACY_ADMIN');
      setDepartment('Central Hospital Pharmacy');
      setSubRole('Inventory Pharmacist');
    } else if (r === 'DOCTOR') {
      setRole('DOCTOR');
      setDepartment('Internal Medicine & Chronic Care');
      setSubRole('Attending Physician');
    }
  }, [searchParams]);

  function switchRole(nextRole: UserRole) {
    setRole(nextRole);
    setError('');
    if (nextRole === 'DOCTOR') {
      setDepartment('Internal Medicine & Chronic Care');
      setSubRole('Attending Physician');
    } else {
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
          password,
          role,
          department,
          sub_role: subRole,
          license_or_staff_id: licenseId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Registration failed.');
        setLoading(false);
        return;
      }
      router.push(data.user.role === 'DOCTOR' ? '/doctor' : '/admin');
      router.refresh();
    } catch {
      setError('Network error while creating account.');
      setLoading(false);
    }
  }

  const isDoctor = role === 'DOCTOR';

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
            className={`h-10 w-10 rounded-xl flex items-center justify-center text-white ${
              isDoctor ? 'bg-teal-600' : 'bg-indigo-600'
            }`}
          >
            <HeartPulse className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              Register Hospital Staff Account
            </h1>
            <p className="text-xs text-slate-500">
              Create a Doctor or Pharmacy Inventory / Supply Chain Administrator profile
            </p>
          </div>
        </div>

        {/* Role Selector */}
        <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 mb-6">
          <button
            type="button"
            onClick={() => switchRole('DOCTOR')}
            className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-xs font-semibold transition ${
              isDoctor
                ? 'bg-white text-teal-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Stethoscope className="h-4 w-4" />
            Doctor Portal
          </button>
          <button
            type="button"
            onClick={() => switchRole('PHARMACY_ADMIN')}
            className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-xs font-semibold transition ${
              !isDoctor
                ? 'bg-white text-indigo-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Boxes className="h-4 w-4" />
            Pharmacy Admin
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
                placeholder={isDoctor ? 'Dr. Kavita Rao' : 'Suresh Menon'}
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-500/30"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {isDoctor ? 'Medical Registration ID' : 'Pharmacist / Staff ID'}
              </label>
              <input
                type="text"
                value={licenseId}
                onChange={(e) => setLicenseId(e.target.value)}
                placeholder={isDoctor ? 'MCI-KA-60112' : 'PCI-INV-3091'}
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-500/30"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {isDoctor ? 'Clinical Designation' : 'Administrator Role'}
              </label>
              {isDoctor ? (
                <select
                  value={subRole}
                  onChange={(e) => setSubRole(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-300 bg-white focus:outline-none"
                >
                  <option value="Attending Physician">Attending Physician</option>
                  <option value="Senior Consultant">Senior Consultant</option>
                  <option value="Resident Doctor">Resident Doctor</option>
                  <option value="Chronic Care Specialist">Chronic Care Specialist</option>
                </select>
              ) : (
                <select
                  value={subRole}
                  onChange={(e) => setSubRole(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-300 bg-white focus:outline-none"
                >
                  <option value="Inventory Pharmacist">Inventory Pharmacist</option>
                  <option value="Pharmacy Supply Chain Manager">
                    Pharmacy Supply Chain Manager
                  </option>
                  <option value="Chief Hospital Pharmacist">
                    Chief Hospital Pharmacist
                  </option>
                  <option value="Cold-Chain Stock Controller">
                    Cold-Chain Stock Controller
                  </option>
                </select>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Department / Unit
              </label>
              {isDoctor ? (
                <select
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-300 bg-white focus:outline-none"
                >
                  <option value="Internal Medicine & Chronic Care">
                    Internal Medicine &amp; Chronic Care
                  </option>
                  <option value="Cardiology & Metabolic Care">
                    Cardiology &amp; Metabolic Care
                  </option>
                  <option value="Pulmonology & Respiratory">
                    Pulmonology &amp; Respiratory
                  </option>
                  <option value="Endocrinology & Diabetes">
                    Endocrinology &amp; Diabetes
                  </option>
                  <option value="Outpatient General Clinic">
                    Outpatient General Clinic
                  </option>
                </select>
              ) : (
                <select
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-300 bg-white focus:outline-none"
                >
                  <option value="Central Hospital Pharmacy">
                    Central Hospital Pharmacy
                  </option>
                  <option value="Pharmacy Supply Chain & Procurement">
                    Pharmacy Supply Chain &amp; Procurement
                  </option>
                  <option value="OPD Dispensing Unit">OPD Dispensing Unit</option>
                  <option value="Cold-Chain & Biologics Store">
                    Cold-Chain &amp; Biologics Store
                  </option>
                </select>
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Hospital Email *
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@healthcircle.org"
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-500/30"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Password * (min 6 characters)
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Create a strong password"
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-500/30"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className={`w-full py-2.5 px-4 rounded-xl text-white font-semibold text-sm transition disabled:opacity-60 ${
              isDoctor
                ? 'bg-teal-600 hover:bg-teal-700'
                : 'bg-indigo-600 hover:bg-indigo-700'
            }`}
          >
            {loading
              ? 'Creating account...'
              : `Create ${isDoctor ? 'Doctor' : 'Pharmacy Admin'} Account`}
          </button>
        </form>

        <p className="mt-5 text-center text-xs text-slate-500">
          Already registered?{' '}
          <Link
            href={`/login?role=${role}`}
            className={`font-semibold hover:underline ${
              isDoctor ? 'text-teal-700' : 'text-indigo-700'
            }`}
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
