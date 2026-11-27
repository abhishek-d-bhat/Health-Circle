import Link from 'next/link';
import {
  Activity,
  ArrowRight,
  Boxes,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  HeartPulse,
  Pill,
  ShieldCheck,
  Stethoscope,
  Truck,
  UserPlus,
} from 'lucide-react';
import { getSessionUser } from '@/lib/session';

export default async function HomePage() {
  const user = await getSessionUser();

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
                Foundation v1.0
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {user ? (
              <Link
                href={user.role === 'DOCTOR' ? '/doctor' : '/admin'}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-500 hover:bg-teal-400 text-slate-950 font-semibold text-sm transition"
              >
                Open {user.role === 'DOCTOR' ? 'Doctor Portal' : 'Pharmacy Admin Portal'}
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
                  Register Staff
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
            Patient Follow-up &amp; Care Continuity Platform — Step 1 Foundation
          </div>
          <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight leading-tight text-white">
            Unified Clinical Care &amp;{' '}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-teal-300 via-emerald-300 to-cyan-300">
              Pharmacy Supply Chain
            </span>{' '}
            Management
          </h1>
          <p className="mt-4 text-lg text-slate-300 leading-relaxed">
            A dedicated hospital platform connecting outpatient doctors with inventory
            pharmacists and supply chain managers in real time—ensuring uninterrupted
            medication availability and laying the clinical backbone for automated
            follow-up and investigation tracking.
          </p>
        </div>

        {/* Dual Portal Cards */}
        <div className="grid md:grid-cols-2 gap-6 mb-12">
          {/* Doctor Portal Card */}
          <div className="rounded-2xl bg-slate-900/90 border border-slate-800 hover:border-teal-500/50 p-7 flex flex-col justify-between transition group shadow-xl">
            <div>
              <div className="flex items-center justify-between mb-5">
                <div className="h-12 w-12 rounded-xl bg-teal-500/15 border border-teal-500/30 flex items-center justify-center text-teal-300">
                  <Stethoscope className="h-6 w-6" />
                </div>
                <span className="text-xs font-semibold uppercase tracking-wider px-2.5 py-1 rounded-md bg-teal-500/10 text-teal-300 border border-teal-500/20">
                  Clinical Portal
                </span>
              </div>

              <h2 className="text-2xl font-bold text-white mb-2">
                Doctor Portal
              </h2>
              <p className="text-sm text-slate-400 mb-6">
                Designed for attending physicians, consultants, and outpatient care
                specialists managing consultations, prescriptions, and care plans.
              </p>

              <ul className="space-y-3 text-sm text-slate-300 mb-8">
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="h-4 w-4 text-teal-400 shrink-0 mt-0.5" />
                  <span>
                    <strong>Patient Registry &amp; Allergies:</strong> Search MRNs,
                    chronic conditions, and drug allergy alerts instantly.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="h-4 w-4 text-teal-400 shrink-0 mt-0.5" />
                  <span>
                    <strong>Consultations &amp; Next Follow-up Scheduling:</strong>{' '}
                    Record vitals, diagnoses, and structured follow-up dates.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="h-4 w-4 text-teal-400 shrink-0 mt-0.5" />
                  <span>
                    <strong>Live-Stock E-Prescribing:</strong> Check real-time
                    hospital pharmacy stock levels before prescribing.
                  </span>
                </li>
              </ul>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-slate-800">
              <Link
                href="/login?role=DOCTOR"
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 font-semibold text-sm transition"
              >
                Doctor Sign In
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/signup?role=DOCTOR"
                className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium text-sm transition"
              >
                Register Doctor
              </Link>
            </div>
          </div>

          {/* Pharmacy & Supply Chain Admin Portal Card */}
          <div className="rounded-2xl bg-slate-900/90 border border-slate-800 hover:border-indigo-500/50 p-7 flex flex-col justify-between transition group shadow-xl">
            <div>
              <div className="flex items-center justify-between mb-5">
                <div className="h-12 w-12 rounded-xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-indigo-300">
                  <Boxes className="h-6 w-6" />
                </div>
                <span className="text-xs font-semibold uppercase tracking-wider px-2.5 py-1 rounded-md bg-indigo-500/10 text-indigo-300 border border-indigo-500/20">
                  Inventory &amp; Supply Chain
                </span>
              </div>

              <h2 className="text-2xl font-bold text-white mb-2">
                Pharmacy Administrator Portal
              </h2>
              <p className="text-sm text-slate-400 mb-6">
                Purpose-built for <strong>Inventory Pharmacists</strong> and{' '}
                <strong>Pharmacy Supply Chain Managers</strong> controlling medicine
                stocks, batches, and vendor replenishment.
              </p>

              <ul className="space-y-3 text-sm text-slate-300 mb-8">
                <li className="flex items-start gap-2.5">
                  <Pill className="h-4 w-4 text-indigo-400 shrink-0 mt-0.5" />
                  <span>
                    <strong>Medicine Stock Ledger &amp; FEFO Batches:</strong> Track
                    batch numbers, expiry dates, cold-chain vaults, and audit logs.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Truck className="h-4 w-4 text-indigo-400 shrink-0 mt-0.5" />
                  <span>
                    <strong>Supply Chain Restock Orders:</strong> Issue purchase
                    orders to pharma suppliers and auto-ingest batches on delivery.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <ClipboardCheck className="h-4 w-4 text-indigo-400 shrink-0 mt-0.5" />
                  <span>
                    <strong>Doctor Prescription Fulfillment Queue:</strong> Dispense
                    prescriptions using automated First-Expired, First-Out deduction.
                  </span>
                </li>
              </ul>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-slate-800">
              <Link
                href="/login?role=PHARMACY_ADMIN"
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white font-semibold text-sm transition"
              >
                Pharmacy Admin Sign In
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/signup?role=PHARMACY_ADMIN"
                className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium text-sm transition"
              >
                Register Admin
              </Link>
            </div>
          </div>
        </div>

        {/* Architecture & Phased Continuity Roadmap Strip */}
        <div className="rounded-2xl bg-slate-900/60 border border-slate-800 p-6 grid sm:grid-cols-3 gap-6">
          <div className="flex items-start gap-3">
            <ShieldCheck className="h-5 w-5 text-teal-400 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-semibold text-white">
                Step 1: Hospital &amp; Stock Foundation (Active)
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                JWT role-isolated Doctor &amp; Pharmacy Admin portals backed by ACID
                SQLite storage.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <CalendarClock className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-semibold text-white">
                Next: Missed Appointments &amp; Overdue Follow-ups
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                Consultation schedules and follow-up dates are already structured for
                automated continuity detection.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <Activity className="h-5 w-5 text-indigo-400 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-semibold text-white">
                Next: Pending Investigations Tracker
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                Lab &amp; diagnostic orders will link directly onto patient MRNs and
                clinical encounters.
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
