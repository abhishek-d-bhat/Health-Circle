'use client';

import { Suspense, useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  AlertCircle,
  ArrowLeft,
  Boxes,
  HeartPulse,
  KeyRound,
  Lock,
  Mail,
  Stethoscope,
  UserCheck,
} from 'lucide-react';
import type { UserRole } from '@/lib/types';

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const roleParam = searchParams.get('role');
  const initialRole: UserRole =
    roleParam === 'PHARMACY_ADMIN'
      ? 'PHARMACY_ADMIN'
      : roleParam === 'PATIENT'
      ? 'PATIENT'
      : 'DOCTOR';

  const [role, setRole] = useState<UserRole>(initialRole);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const r = searchParams.get('role');
    if (r === 'DOCTOR' || r === 'PHARMACY_ADMIN' || r === 'PATIENT') {
      setRole(r);
    }
  }, [searchParams]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          password,
          expected_role: role,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Authentication failed.');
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
      setError('Network error while signing in.');
      setLoading(false);
    }
  }

  function fillCredentials(
    presetRole: UserRole,
    presetEmail: string,
    presetPass: string
  ) {
    setRole(presetRole);
    setEmail(presetEmail);
    setPassword(presetPass);
    setError('');
  }

  const accentBg =
    role === 'DOCTOR'
      ? 'bg-teal-600 hover:bg-teal-700'
      : role === 'PHARMACY_ADMIN'
      ? 'bg-indigo-600 hover:bg-indigo-700'
      : 'bg-sky-600 hover:bg-sky-700';

  const accentBadge =
    role === 'DOCTOR'
      ? 'bg-teal-600'
      : role === 'PHARMACY_ADMIN'
      ? 'bg-indigo-600'
      : 'bg-sky-600';

  const accentLink =
    role === 'DOCTOR'
      ? 'text-teal-700'
      : role === 'PHARMACY_ADMIN'
      ? 'text-indigo-700'
      : 'text-sky-700';

  return (
    <div className="w-full max-w-md">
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
              Sign in to Health-Circle
            </h1>
            <p className="text-xs text-slate-500">
              Role-isolated JWT hospital &amp; patient portal authentication
            </p>
          </div>
        </div>

        {/* 3-Role Selector Tabs */}
        <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-100 mb-6">
          <button
            type="button"
            onClick={() => {
              setRole('DOCTOR');
              setError('');
            }}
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
            onClick={() => {
              setRole('PHARMACY_ADMIN');
              setError('');
            }}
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
            onClick={() => {
              setRole('PATIENT');
              setError('');
            }}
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
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Email Address
            </label>
            <div className="relative">
              <Mail className="h-4 w-4 text-slate-400 absolute left-3.5 top-3" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={
                  role === 'DOCTOR'
                    ? 'doctor@healthcircle.org'
                    : role === 'PHARMACY_ADMIN'
                    ? 'pharmacist@healthcircle.org'
                    : 'kavya.sharma@example.com'
                }
                className="w-full pl-10 pr-3.5 py-2.5 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-500/30"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Password
            </label>
            <div className="relative">
              <Lock className="h-4 w-4 text-slate-400 absolute left-3.5 top-3" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full pl-10 pr-3.5 py-2.5 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-500/30"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className={`w-full py-2.5 px-4 rounded-xl text-white font-semibold text-sm transition disabled:opacity-60 ${accentBg}`}
          >
            {loading
              ? 'Signing in...'
              : `Sign in to ${
                  role === 'DOCTOR'
                    ? 'Doctor'
                    : role === 'PHARMACY_ADMIN'
                    ? 'Administrator'
                    : 'Patient'
                } Portal`}
          </button>
        </form>

        <p className="mt-5 text-center text-xs text-slate-500">
          Don&apos;t have an account yet?{' '}
          <Link
            href={`/signup?role=${role}`}
            className={`font-semibold hover:underline ${accentLink}`}
          >
            Create {role === 'PATIENT' ? 'a Patient' : 'a Staff'} account
          </Link>
        </p>
      </div>

      {/* Pre-seeded Test Accounts Helper */}
      <div className="mt-4 bg-white rounded-2xl border border-slate-200 p-4">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 mb-2.5">
          <KeyRound className="h-3.5 w-3.5 text-slate-500" />
          Pre-seeded Demo Accounts (Click to Autofill)
        </div>
        <div className="space-y-2">
          <button
            type="button"
            onClick={() =>
              fillCredentials(
                'PATIENT',
                'kavya.sharma@example.com',
                'Patient@123'
              )
            }
            className="w-full text-left p-2.5 rounded-xl border border-slate-200 hover:border-sky-400 hover:bg-sky-50/40 transition flex items-center justify-between text-xs"
          >
            <div>
              <div className="font-semibold text-slate-800">
                Kavya Sharma (Waiting on Out-of-Stock Azithromycin)
              </div>
              <div className="text-slate-500">
                kavya.sharma@example.com &bull; Patient@123
              </div>
            </div>
            <span className="px-2 py-0.5 rounded bg-sky-100 text-sky-800 font-medium">
              Patient
            </span>
          </button>

          <button
            type="button"
            onClick={() =>
              fillCredentials(
                'PATIENT',
                'rajeshwari.iyer@example.com',
                'Patient@123'
              )
            }
            className="w-full text-left p-2.5 rounded-xl border border-slate-200 hover:border-sky-400 hover:bg-sky-50/40 transition flex items-center justify-between text-xs"
          >
            <div>
              <div className="font-semibold text-slate-800">
                Rajeshwari Iyer (Dosage Schedule + Pending Appt)
              </div>
              <div className="text-slate-500">
                rajeshwari.iyer@example.com &bull; Patient@123
              </div>
            </div>
            <span className="px-2 py-0.5 rounded bg-sky-100 text-sky-800 font-medium">
              Patient
            </span>
          </button>

          <button
            type="button"
            onClick={() =>
              fillCredentials('DOCTOR', 'doctor@healthcircle.org', 'Doctor@123')
            }
            className="w-full text-left p-2.5 rounded-xl border border-slate-200 hover:border-teal-400 hover:bg-teal-50/40 transition flex items-center justify-between text-xs"
          >
            <div>
              <div className="font-semibold text-slate-800">
                Dr. Aarav Mehta (Internal Medicine)
              </div>
              <div className="text-slate-500">
                doctor@healthcircle.org &bull; Doctor@123
              </div>
            </div>
            <span className="px-2 py-0.5 rounded bg-teal-100 text-teal-800 font-medium">
              Doctor
            </span>
          </button>

          <button
            type="button"
            onClick={() =>
              fillCredentials(
                'PHARMACY_ADMIN',
                'supplychain@healthcircle.org',
                'Admin@123'
              )
            }
            className="w-full text-left p-2.5 rounded-xl border border-slate-200 hover:border-indigo-400 hover:bg-indigo-50/40 transition flex items-center justify-between text-xs"
          >
            <div>
              <div className="font-semibold text-slate-800">
                Ananya Deshmukh (Admin: Supply Chain &amp; Confirmations)
              </div>
              <div className="text-slate-500">
                supplychain@healthcircle.org &bull; Admin@123
              </div>
            </div>
            <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 font-medium">
              Admin
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center px-4 py-10">
      <Suspense
        fallback={
          <div className="text-sm text-slate-500">Loading login portal...</div>
        }
      >
        <LoginFormContent />
      </Suspense>
    </div>
  );
}
