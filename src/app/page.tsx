import Link from 'next/link';
import {
  Activity,
  ArrowRight,
  BellRing,
  Boxes,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  HeartPulse,
  Pill,
  ShieldCheck,
  Smartphone,
  Stethoscope,
  Truck,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { getSessionUser } from '@/lib/session';

export default async function HomePage() {
  const user = await getSessionUser();

  const portalHref =
    user?.role === 'DOCTOR'
      ? '/doctor'
      : user?.role === 'PHARMACY_ADMIN'
      ? '/admin'
      : '/patient';

  const portalLabel =
    user?.role === 'DOCTOR'
      ? 'Doctor Portal'
      : user?.role === 'PHARMACY_ADMIN'
      ? 'Administrator Portal'
      : 'Patient Portal';

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 text-white">
      {/* Top Navbar */}
      <header className="border-b border-slate-800/80 bg-slate-950/70 backdrop-blur sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-teal-400 to-emerald-600 flex items-center justify-center shadow-lg shadow-teal-500/20">
              <HeartPulse className="h-5 w-5 text-slate-950 stroke-[2.5]" />
            </div>
            <div>
              <span className="font-bold text-lg tracking-tight text-white">
                Health-Circle
              </span>
              <span className="ml-2 text-xs font-medium px-2 py-0.5 rounded-full bg-teal-500/15 text-teal-300 border border-teal-500/30">
                Care Continuity v2.0
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {user ? (
              <Link
                href={portalHref}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-500 hover:bg-teal-400 text-slate-950 font-semibold text-sm transition"
              >
                Open {portalLabel}
                <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="px-4 py-2 rounded-lg text-sm font-medium text-slate-200 hover:text-white hover:bg-slate-800 transition"
                >
                  Sign In
                </Link>
                <Link
                  href="/signup"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-500 hover:bg-teal-400 text-slate-950 font-semibold text-sm transition"
                >
                  <UserPlus className="h-4 w-4" />
                  Create Account
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-6 py-14">
        <div className="max-w-3xl mb-12">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-800/90 border border-slate-700 text-xs font-medium text-teal-300 mb-5">
            <Activity className="h-3.5 w-3.5" />
            Patient Follow-up, Pharmacy Supply Chain &amp; Care Continuity Platform
          </div>
          <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight leading-tight text-white">
            Connected Care Across{' '}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-teal-300 via-sky-300 to-indigo-300">
              Doctors, Pharmacy Admins &amp; Patients
            </span>
          </h1>
          <p className="mt-4 text-lg text-slate-300 leading-relaxed">
            Role-isolated hospital workflows linking clinical consultations,
            FEFO pharmacy inventory &amp; supplier replenishment, administrator-confirmed
            appointments, and automated Phone (SMS) + Email patient notifications.
          </p>
        </div>

        {/* Three Portal Cards */}
        <div className="grid lg:grid-cols-3 gap-6 mb-12">
          {/* Doctor Portal Card */}
          <div className="rounded-2xl bg-slate-900/90 border border-slate-800 hover:border-teal-500/50 p-6 flex flex-col justify-between transition shadow-xl">
            <div>
              <div className="flex items-center justify-between mb-5">
                <div className="h-11 w-11 rounded-xl bg-teal-500/15 border border-teal-500/30 flex items-center justify-center text-teal-300">
                  <Stethoscope className="h-5 w-5" />
                </div>
                <span className="text-[11px] font-semibold uppercase tracking-wider px-2.5 py-1 rounded-md bg-teal-500/10 text-teal-300 border border-teal-500/20">
                  Clinical Portal
                </span>
              </div>

              <h2 className="text-xl font-bold text-white mb-2">
                Doctor Portal
              </h2>
              <p className="text-xs text-slate-400 mb-5">
                For attending physicians &amp; consultants managing clinical
                encounters, follow-up dates, and e-prescriptions.
              </p>

              <ul className="space-y-2.5 text-xs text-slate-300 mb-7">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="h-4 w-4 text-teal-400 shrink-0 mt-0.5" />
                  <span>Patient MRN registry with drug allergy warnings</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="h-4 w-4 text-teal-400 shrink-0 mt-0.5" />
                  <span>Confirmed consultation schedule &amp; follow-up dates</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="h-4 w-4 text-teal-400 shrink-0 mt-0.5" />
                  <span>Live-stock e-prescribing with auto patient alerts</span>
                </li>
              </ul>
            </div>

            <div className="flex items-center gap-2.5 pt-4 border-t border-slate-800">
              <Link
                href="/login?role=DOCTOR"
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 font-semibold text-xs transition"
              >
                Doctor Sign In
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link
                href="/signup?role=DOCTOR"
                className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium text-xs transition"
              >
                Register
              </Link>
            </div>
          </div>

          {/* Administrator Portal Card */}
          <div className="rounded-2xl bg-slate-900/90 border border-slate-800 hover:border-indigo-500/50 p-6 flex flex-col justify-between transition shadow-xl">
            <div>
              <div className="flex items-center justify-between mb-5">
                <div className="h-11 w-11 rounded-xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-indigo-300">
                  <Boxes className="h-5 w-5" />
                </div>
                <span className="text-[11px] font-semibold uppercase tracking-wider px-2.5 py-1 rounded-md bg-indigo-500/10 text-indigo-300 border border-indigo-500/20">
                  Pharmacy &amp; Operations
                </span>
              </div>

              <h2 className="text-xl font-bold text-white mb-2">
                Administrator Portal
              </h2>
              <p className="text-xs text-slate-400 mb-5">
                Full operational authority for Inventory Pharmacists &amp; Supply
                Chain Managers controlling stocks and booking confirmations.
              </p>

              <ul className="space-y-2.5 text-xs text-slate-300 mb-7">
                <li className="flex items-start gap-2">
                  <Pill className="h-4 w-4 text-indigo-400 shrink-0 mt-0.5" />
                  <span>Medicine stock ledger, FEFO batches &amp; expiry control</span>
                </li>
                <li className="flex items-start gap-2">
                  <Truck className="h-4 w-4 text-indigo-400 shrink-0 mt-0.5" />
                  <span>
                    Supplier restock POs (auto-notifies waiting patients on arrival!)
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <ClipboardCheck className="h-4 w-4 text-indigo-400 shrink-0 mt-0.5" />
                  <span>
                    Confirm patient appointment requests &amp; dispense prescriptions
                  </span>
                </li>
              </ul>
            </div>

            <div className="flex items-center gap-2.5 pt-4 border-t border-slate-800">
              <Link
                href="/login?role=PHARMACY_ADMIN"
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white font-semibold text-xs transition"
              >
                Admin Sign In
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link
                href="/signup?role=PHARMACY_ADMIN"
                className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium text-xs transition"
              >
                Register
              </Link>
            </div>
          </div>

          {/* Patient Portal Card */}
          <div className="rounded-2xl bg-slate-900/90 border border-slate-800 hover:border-sky-500/50 p-6 flex flex-col justify-between transition shadow-xl">
            <div>
              <div className="flex items-center justify-between mb-5">
                <div className="h-11 w-11 rounded-xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-300">
                  <UserCheck className="h-5 w-5" />
                </div>
                <span className="text-[11px] font-semibold uppercase tracking-wider px-2.5 py-1 rounded-md bg-sky-500/10 text-sky-300 border border-sky-500/20">
                  Patient Care Access
                </span>
              </div>

              <h2 className="text-xl font-bold text-white mb-2">
                Patient Portal
              </h2>
              <p className="text-xs text-slate-400 mb-5">
                Scoped, read-only personal portal for medication adherence,
                restock alerts, and requesting doctor appointments.
              </p>

              <ul className="space-y-2.5 text-xs text-slate-300 mb-7">
                <li className="flex items-start gap-2">
                  <BellRing className="h-4 w-4 text-sky-400 shrink-0 mt-0.5" />
                  <span>
                    Daily dosage reminders &amp; instant out-of-stock arrival alerts
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <Smartphone className="h-4 w-4 text-sky-400 shrink-0 mt-0.5" />
                  <span>
                    Multi-channel notifications via Phone (SMS) &amp; Email
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CalendarClock className="h-4 w-4 text-sky-400 shrink-0 mt-0.5" />
                  <span>
                    View own prescriptions &amp; request appointments (Admin confirmed)
                  </span>
                </li>
              </ul>
            </div>

            <div className="flex items-center gap-2.5 pt-4 border-t border-slate-800">
              <Link
                href="/login?role=PATIENT"
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs transition"
              >
                Patient Sign In
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link
                href="/signup?role=PATIENT"
                className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium text-xs transition"
              >
                Register
              </Link>
            </div>
          </div>
        </div>

        {/* Security & Notification Architecture Strip */}
        <div className="rounded-2xl bg-slate-900/60 border border-slate-800 p-6 grid sm:grid-cols-3 gap-6">
          <div className="flex items-start gap-3">
            <ShieldCheck className="h-5 w-5 text-teal-400 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-semibold text-white">
                Strict Role Authority Separation
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                Patients only view their own prescriptions &amp; stock status;
                appointment requests require Administrator confirmation.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <BellRing className="h-5 w-5 text-sky-400 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-semibold text-white">
                Automated Restock &amp; Dosage Alerts
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                Receiving a pharmacy PO or batch automatically notifies waiting
                patients that their out-of-stock medicine has arrived.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <Smartphone className="h-5 w-5 text-indigo-400 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-semibold text-white">
                Phone (SMS) + Email Delivery
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                Supports live SMTP &amp; Twilio/Fast2SMS gateways with built-in
                delivery logging for every notification.
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
