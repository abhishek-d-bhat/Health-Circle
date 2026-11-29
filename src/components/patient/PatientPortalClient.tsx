'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Bell,
  BellRing,
  Calendar,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Fingerprint,
  HeartHandshake,
  HeartPulse,
  LogOut,
  Mail,
  PackageCheck,
  Pill,
  RefreshCw,
  Save,
  ShieldAlert,
  Smartphone,
  Sparkles,
  Stethoscope,
  UserCheck,
  X,
} from 'lucide-react';
import type {
  AuthUser,
  Consultation,
  DoctorDirectoryItem,
  DosageScheduleItem,
  DoseSlot,
  Patient,
  PatientNotification,
  PatientSanitizedPrescription,
} from '@/lib/types';

type PatientTab =
  | 'overview'
  | 'home_doctor'
  | 'prescriptions'
  | 'appointments'
  | 'notifications';

export default function PatientPortalClient({ user }: { user: AuthUser }) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<PatientTab>('overview');
  const [patient, setPatient] = useState<Patient | null>(null);
  const [doctors, setDoctors] = useState<DoctorDirectoryItem[]>([]);
  const [prescriptions, setPrescriptions] = useState<
    PatientSanitizedPrescription[]
  >([]);
  const [dosageSchedule, setDosageSchedule] = useState<DosageScheduleItem[]>(
    []
  );
  const [appointments, setAppointments] = useState<Consultation[]>([]);
  const [notifications, setNotifications] = useState<PatientNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const [notifFilter, setNotifFilter] = useState<string>('ALL');
  const [showBookModal, setShowBookModal] = useState(false);

  // Home Doctor Auto-Recognition Setup State
  const [hdForm, setHdForm] = useState({
    primary_doctor_id: 0,
    home_doctor_auto_recognize: true,
    preferred_general_channel:
      'Morning OPD / Quick Family-Doctor General Consult',
    care_ideologies: '',
    emergency_contact: '',
  });
  const [savingHd, setSavingHd] = useState(false);

  // Appointment Booking Request Form
  const [bookForm, setBookForm] = useState({
    doctor_id: 0,
    visit_type: 'Home-Doctor General Case',
    use_home_doctor_recognition: true,
    scheduled_at: (() => {
      const d = new Date();
      d.setDate(d.getDate() + 1);
      d.setHours(10, 30, 0, 0);
      return d.toISOString().slice(0, 16);
    })(),
    chief_complaint: '',
  });

  const loadPortalData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/patient/portal');
      const data = await res.json();
      if (!res.ok) {
        setBanner({
          type: 'error',
          message: data.error || 'Could not load patient records.',
        });
        return;
      }
      const p: Patient = data.patient;
      setPatient(p);
      setDoctors(data.doctors || []);
      setPrescriptions(data.prescriptions || []);
      setDosageSchedule(data.dailyDosageSchedule || []);
      setAppointments(data.appointments || []);
      setNotifications(data.notifications || []);

      const defaultDocId =
        p?.primary_doctor_id || data.doctors?.[0]?.id || 0;
      const autoRecOn = Number(p?.home_doctor_auto_recognize ?? 1) === 1;

      setHdForm({
        primary_doctor_id: defaultDocId,
        home_doctor_auto_recognize: autoRecOn,
        preferred_general_channel:
          p?.preferred_general_channel ||
          'Morning OPD / Quick Family-Doctor General Consult',
        care_ideologies: p?.care_ideologies || '',
        emergency_contact: p?.emergency_contact || '',
      });

      setBookForm((prev) => ({
        ...prev,
        doctor_id: defaultDocId,
        use_home_doctor_recognition: autoRecOn,
        visit_type: autoRecOn
          ? 'Home-Doctor General Case'
          : 'Outpatient Consultation',
      }));
    } catch {
      setBanner({
        type: 'error',
        message: 'Network error loading your Patient Portal.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPortalData();
  }, [loadPortalData]);

  async function handleLogout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/login?role=PATIENT');
    router.refresh();
  }

  async function handleSaveHomeDoctorSetup(e: React.FormEvent) {
    e.preventDefault();
    setSavingHd(true);
    setBanner(null);
    try {
      const res = await fetch('/api/patient/portal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'UPDATE_HOME_DOCTOR_RECOGNITION',
          ...hdForm,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner({
          type: 'error',
          message:
            data.error || 'Failed to update Home Doctor Auto-Recognition.',
        });
        setSavingHd(false);
        return;
      }
      setBanner({
        type: 'success',
        message: `Home Doctor Auto-Recognition saved! Linked to ${data.doctor_name} (Token: ${data.recognition_code}). SMS & Email confirmation dispatched.`,
      });
      loadPortalData();
    } catch {
      setBanner({
        type: 'error',
        message: 'Network error updating Home Doctor settings.',
      });
    } finally {
      setSavingHd(false);
    }
  }

  function openQuickHomeDoctorGeneralCall() {
    const autoOn = Number(patient?.home_doctor_auto_recognize ?? 1) === 1;
    setBookForm((prev) => ({
      ...prev,
      doctor_id: patient?.primary_doctor_id || doctors[0]?.id || 0,
      use_home_doctor_recognition: autoOn,
      visit_type: 'Home-Doctor General Case',
      chief_complaint: '',
    }));
    setShowBookModal(true);
  }

  async function handleMarkDoseTaken(prescriptionItemId: number, slot: DoseSlot) {
    setBanner(null);
    const res = await fetch('/api/patient/portal', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'LOG_DOSE',
        prescription_item_id: prescriptionItemId,
        slot,
      }),
    });
    if (res.ok) {
      setBanner({
        type: 'success',
        message: `Marked ${slot.toLowerCase()} medication dose as taken for today.`,
      });
      loadPortalData();
    }
  }

  async function handleSendDosageReminder() {
    setBanner(null);
    const res = await fetch('/api/patient/portal', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'SEND_DOSAGE_REMINDER' }),
    });
    const data = await res.json();
    if (!res.ok) {
      setBanner({
        type: 'error',
        message: data.error || 'Could not send dosage reminder.',
      });
      return;
    }
    setBanner({
      type: 'success',
      message: `Dosage reminder dispatched to your phone (${patient?.phone}) and email (${patient?.email})!`,
    });
    loadPortalData();
  }

  async function handleSubscribeRestock(
    medicineId: number,
    prescriptionId: number
  ) {
    setBanner(null);
    const res = await fetch('/api/patient/portal', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'SUBSCRIBE_RESTOCK',
        medicine_id: medicineId,
        prescription_id: prescriptionId,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setBanner({
        type: 'error',
        message: data.error || 'Failed to subscribe to restock alert.',
      });
      return;
    }
    setBanner({
      type: 'success',
      message:
        data.message ||
        'Subscribed! You will receive an SMS & Email when pharmacy stock arrives.',
    });
    loadPortalData();
  }

  async function handleBookAppointment(e: React.FormEvent) {
    e.preventDefault();
    setBanner(null);
    const res = await fetch('/api/patient/portal', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'BOOK_APPOINTMENT',
        ...bookForm,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setBanner({
        type: 'error',
        message: data.error || 'Failed to submit appointment request.',
      });
      return;
    }
    setShowBookModal(false);
    setBookForm((p) => ({ ...p, chief_complaint: '' }));
    setBanner({
      type: 'success',
      message: data.is_home_doctor_general_case
        ? `Auto-recognized you with ${patient?.primary_doctor_name}! Priority Home-Doctor request sent to Administration for slot confirmation (SMS & Email sent).`
        : 'Appointment request submitted! Status: Pending Hospital Administrator Confirmation (SMS & Email sent).',
    });
    loadPortalData();
  }

  async function handleMarkNotificationsRead() {
    await fetch('/api/patient/portal', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'MARK_NOTIFICATIONS_READ' }),
    });
    loadPortalData();
  }

  const unreadNotifs = notifications.filter((n) => n.is_read === 0).length;
  const takenDosesCount = dosageSchedule.filter((d) => d.taken_today).length;
  const pendingApptsCount = appointments.filter(
    (a) => a.status === 'PENDING_ADMIN_APPROVAL'
  ).length;
  const confirmedApptsCount = appointments.filter(
    (a) => a.status === 'SCHEDULED'
  ).length;
  const isAutoRecEnabled =
    Number(patient?.home_doctor_auto_recognize ?? 1) === 1;

  const outOfStockItems = prescriptions
    .filter((rx) => rx.status !== 'CANCELLED')
    .flatMap((rx) =>
      rx.items
        .filter((it) => it.pharmacy_availability === 'OUT_OF_STOCK')
        .map((it) => ({ ...it, rx_number: rx.rx_number, rx_id: rx.id }))
    );

  const filteredNotifs = notifications.filter((n) =>
    notifFilter === 'ALL' ? true : n.category === notifFilter
  );

  return (
    <div className="min-h-screen flex bg-slate-50">
      {/* Sidebar */}
      <aside className="w-68 bg-slate-900 text-slate-200 flex flex-col shrink-0 border-r border-slate-800">
        <div className="p-5 border-b border-slate-800 flex items-center gap-3">
          <div className="h-9 w-9 rounded-xl bg-sky-500 text-slate-950 flex items-center justify-center">
            <HeartPulse className="h-5 w-5 stroke-[2.5]" />
          </div>
          <div>
            <div className="font-bold text-white leading-tight">
              Health-Circle
            </div>
            <div className="text-[11px] text-sky-400 font-medium">
              Patient Care Portal
            </div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          <button
            onClick={() => setActiveTab('overview')}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition ${
              activeTab === 'overview'
                ? 'bg-sky-500/20 text-sky-300 border border-sky-500/30'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <span className="flex items-center gap-3">
              <UserCheck className="h-4 w-4" />
              My Care &amp; Dosages
            </span>
            {dosageSchedule.length > 0 && (
              <span className="text-xs px-2 py-0.5 rounded-full bg-slate-800 text-sky-300">
                {takenDosesCount}/{dosageSchedule.length}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('home_doctor')}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition ${
              activeTab === 'home_doctor'
                ? 'bg-sky-500/20 text-sky-300 border border-sky-500/30'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <span className="flex items-center gap-3">
              <Fingerprint className="h-4 w-4" />
              Home Doctor Auto-ID
            </span>
            <span
              className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                isAutoRecEnabled
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'bg-slate-800 text-slate-400'
              }`}
            >
              {isAutoRecEnabled ? 'ACTIVE' : 'OFF'}
            </span>
          </button>

          <button
            onClick={() => setActiveTab('prescriptions')}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition ${
              activeTab === 'prescriptions'
                ? 'bg-sky-500/20 text-sky-300 border border-sky-500/30'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <span className="flex items-center gap-3">
              <Pill className="h-4 w-4" />
              My Prescriptions &amp; Stock
            </span>
            <span className="text-xs px-2 py-0.5 rounded-full bg-slate-800 text-slate-300">
              {prescriptions.length}
            </span>
          </button>

          <button
            onClick={() => setActiveTab('appointments')}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition ${
              activeTab === 'appointments'
                ? 'bg-sky-500/20 text-sky-300 border border-sky-500/30'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <span className="flex items-center gap-3">
              <Calendar className="h-4 w-4" />
              My Appointments
            </span>
            {pendingApptsCount > 0 && (
              <span className="text-xs px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300">
                {pendingApptsCount} pending
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('notifications')}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition ${
              activeTab === 'notifications'
                ? 'bg-sky-500/20 text-sky-300 border border-sky-500/30'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <span className="flex items-center gap-3">
              <Bell className="h-4 w-4" />
              SMS &amp; Email Alerts
            </span>
            {unreadNotifs > 0 && (
              <span className="text-xs px-2 py-0.5 rounded-full bg-rose-500/25 text-rose-300">
                {unreadNotifs} new
              </span>
            )}
          </button>
        </nav>

        <div className="p-4 border-t border-slate-800 space-y-3">
          <div className="rounded-xl bg-slate-800/80 p-3">
            <div className="text-xs font-semibold text-white truncate">
              {patient?.full_name || user.full_name}
            </div>
            <div className="text-[11px] font-mono text-sky-400">
              MRN: {patient?.mrn || user.license_or_staff_id}
            </div>
            {patient?.recognition_code && (
              <div className="text-[10px] font-mono text-emerald-400 mt-0.5">
                Token: {patient.recognition_code}
              </div>
            )}
          </div>
          <button
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-slate-800 hover:bg-rose-600/20 hover:text-rose-300 text-xs font-semibold text-slate-300 transition"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Header */}
        <header className="h-16 bg-white border-b border-slate-200 px-6 flex items-center justify-between sticky top-0 z-20">
          <div>
            <h1 className="text-lg font-bold text-slate-900">
              {activeTab === 'overview' &&
                'My Medication Dosages & Care Continuity'}
              {activeTab === 'home_doctor' &&
                'Home / Family Doctor Auto-Recognition System'}
              {activeTab === 'prescriptions' &&
                'My Prescriptions & Pharmacy Stock Availability'}
              {activeTab === 'appointments' &&
                'Doctor Appointments (Admin-Confirmed)'}
              {activeTab === 'notifications' &&
                'Multi-Channel Notifications (In-App, SMS & Email)'}
            </h1>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={loadPortalData}
              className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 transition"
              title="Refresh my health portal"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              onClick={handleSendDosageReminder}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition"
            >
              <BellRing className="h-4 w-4 text-sky-600" />
              SMS/Email Dosage Reminder
            </button>
            <button
              onClick={openQuickHomeDoctorGeneralCall}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-xs font-semibold text-white transition shadow-sm"
            >
              <Sparkles className="h-4 w-4" />
              Consult Home Doctor
            </button>
          </div>
        </header>

        <main className="p-6 space-y-6 max-w-7xl w-full mx-auto">
          {/* Patient Least-Privilege Access Notice */}
          <div className="bg-sky-50/70 border border-sky-200 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-sky-900">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-sky-600 shrink-0" />
              <span>
                <strong>Scoped Patient Access:</strong> View personal
                prescriptions, configure your{' '}
                <strong>Home Doctor Auto-Recognition</strong>, and request
                appointments (confirmed by Hospital Administration).
              </span>
            </div>
            {patient && (
              <div className="flex items-center gap-3 text-[11px] font-medium text-sky-800">
                <span className="inline-flex items-center gap-1">
                  <Smartphone className="h-3.5 w-3.5" /> {patient.phone}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Mail className="h-3.5 w-3.5" /> {patient.email}
                </span>
              </div>
            )}
          </div>

          {banner && (
            <div
              className={`p-3.5 rounded-xl border flex items-center justify-between text-sm ${
                banner.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              <span>{banner.message}</span>
              <button
                onClick={() => setBanner(null)}
                className="text-xs font-semibold underline ml-4"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* OVERVIEW TAB */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* Home Doctor Auto-Recognition Quick Card */}
              {patient && (
                <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 text-white rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-md">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                        <Fingerprint className="h-3.5 w-3.5" />
                        {isAutoRecEnabled
                          ? `Home Doctor Auto-Recognition ACTIVE (${patient.recognition_code})`
                          : 'Home Doctor Auto-Recognition Paused'}
                      </span>
                    </div>
                    <h2 className="text-base font-bold">
                      My Family / Home Doctor:{' '}
                      <span className="text-sky-300">
                        {patient.primary_doctor_name || 'Not Set'}
                      </span>{' '}
                      <span className="text-xs font-normal text-slate-300">
                        ({patient.primary_doctor_department})
                      </span>
                    </h2>
                    <p className="text-xs text-slate-300">
                      For any general illness or routine follow-up, your Home
                      Doctor automatically receives your medical history,
                      allergies, and care preferences without repeating details.
                    </p>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <button
                      onClick={() => setActiveTab('home_doctor')}
                      className="px-3.5 py-2 rounded-xl bg-slate-700 hover:bg-slate-600 text-xs font-semibold text-white transition"
                    >
                      Configure Auto-ID
                    </button>
                    <button
                      onClick={openQuickHomeDoctorGeneralCall}
                      className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-bold transition"
                    >
                      Quick General Case Request
                    </button>
                  </div>
                </div>
              )}

              {/* Out-of-Stock Restock Watch Alert Banner */}
              {outOfStockItems.length > 0 && (
                <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
                    <div className="text-xs text-amber-900">
                      <div className="font-bold text-sm">
                        Pharmacy Restock Watch Active ({outOfStockItems.length}{' '}
                        Medication{outOfStockItems.length > 1 ? 's' : ''})
                      </div>
                      <p className="mt-0.5">
                        {outOfStockItems
                          .map((i) => `${i.medicine_name} (${i.strength})`)
                          .join(', ')}{' '}
                        is currently out of stock at the pharmacy. As soon as
                        supply arrives, we will notify you via{' '}
                        <strong>Phone SMS ({patient?.phone})</strong> and{' '}
                        <strong>Email ({patient?.email})</strong>.
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => setActiveTab('prescriptions')}
                    className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold shrink-0"
                  >
                    View Stock Status
                  </button>
                </div>
              )}

              {/* KPI Cards */}
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white rounded-2xl border border-slate-200 p-4">
                  <div className="text-[11px] font-semibold text-slate-500 uppercase">
                    My Home Doctor
                  </div>
                  <div className="text-base font-bold text-slate-900 mt-1.5 truncate">
                    {patient?.primary_doctor_name || 'Hospital OPD Clinic'}
                  </div>
                  <div className="text-xs text-sky-700 mt-0.5 truncate">
                    Token: {patient?.recognition_code}
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 p-4">
                  <div className="text-[11px] font-semibold text-slate-500 uppercase">
                    Today&apos;s Doses Taken
                  </div>
                  <div className="text-2xl font-bold text-slate-900 mt-1.5">
                    {takenDosesCount} / {dosageSchedule.length}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Daily adherence tracker
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 p-4">
                  <div className="text-[11px] font-semibold text-slate-500 uppercase">
                    Appointments Status
                  </div>
                  <div className="text-2xl font-bold text-slate-900 mt-1.5">
                    {confirmedApptsCount} Confirmed
                  </div>
                  <div className="text-xs text-amber-700 mt-0.5">
                    {pendingApptsCount} awaiting Admin confirmation
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 p-4">
                  <div className="text-[11px] font-semibold text-slate-500 uppercase">
                    SMS &amp; Email Alerts
                  </div>
                  <div className="text-2xl font-bold text-sky-700 mt-1.5">
                    {notifications.length}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {unreadNotifs} unread notification(s)
                  </div>
                </div>
              </div>

              <div className="grid lg:grid-cols-3 gap-6">
                {/* Daily Medication Dosage Schedule */}
                <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                    <div>
                      <h2 className="text-sm font-bold text-slate-900">
                        Today&apos;s Medication Dosage Schedule
                      </h2>
                      <p className="text-xs text-slate-500">
                        Generated automatically from your active prescriptions
                      </p>
                    </div>
                    <button
                      onClick={handleSendDosageReminder}
                      className="text-xs font-semibold text-sky-700 hover:underline"
                    >
                      Send Reminder to Phone/Email
                    </button>
                  </div>

                  <div className="divide-y divide-slate-100">
                    {dosageSchedule.map((d, idx) => (
                      <div
                        key={`${d.prescription_item_id}-${d.slot}-${idx}`}
                        className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70"
                      >
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-sky-100 text-sky-800">
                              {d.slot_time_label}
                            </span>
                            <span className="font-bold text-sm text-slate-900">
                              {d.medicine_name} ({d.strength})
                            </span>
                            <span className="text-xs font-mono text-slate-400">
                              {d.rx_number}
                            </span>
                          </div>
                          <div className="text-xs text-slate-600 mt-1">
                            Instruction: <strong>{d.dosage_instruction}</strong>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {d.pharmacy_availability === 'OUT_OF_STOCK' ? (
                            <span className="px-3 py-1.5 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 text-xs font-semibold">
                              Awaiting Pharmacy Stock
                            </span>
                          ) : d.taken_today ? (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-100 text-emerald-800 text-xs font-semibold">
                              <CheckCircle2 className="h-4 w-4" />
                              Dose Taken
                            </span>
                          ) : (
                            <button
                              onClick={() =>
                                handleMarkDoseTaken(
                                  d.prescription_item_id,
                                  d.slot
                                )
                              }
                              className="px-3.5 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold transition"
                            >
                              Mark Taken
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                    {dosageSchedule.length === 0 && (
                      <div className="p-8 text-center text-sm text-slate-500">
                        No active daily medication schedules yet.
                      </div>
                    )}
                  </div>
                </div>

                {/* Recent SMS & Email Notifications Preview */}
                <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                    <h2 className="text-sm font-bold text-slate-900">
                      Recent SMS &amp; Email Alerts
                    </h2>
                    <button
                      onClick={() => setActiveTab('notifications')}
                      className="text-xs font-semibold text-sky-700 hover:underline"
                    >
                      All ({notifications.length})
                    </button>
                  </div>
                  <div className="divide-y divide-slate-100 max-h-[380px] overflow-y-auto">
                    {notifications.slice(0, 5).map((n) => (
                      <div key={n.id} className="p-4 text-xs space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              n.category === 'STOCK_ARRIVED'
                                ? 'bg-emerald-100 text-emerald-800'
                                : n.category === 'DOSAGE_REMINDER'
                                ? 'bg-sky-100 text-sky-800'
                                : 'bg-indigo-100 text-indigo-800'
                            }`}
                          >
                            {n.category.replace('_', ' ')}
                          </span>
                          <span className="text-[11px] text-slate-400">
                            SMS + Email Sent
                          </span>
                        </div>
                        <div className="font-semibold text-slate-900">
                          {n.title}
                        </div>
                        <p className="text-slate-600 line-clamp-3">
                          {n.message}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* HOME DOCTOR AUTO-RECOGNITION TAB */}
          {activeTab === 'home_doctor' && patient && (
            <div className="grid lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
                <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-100">
                  <div>
                    <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                      <Fingerprint className="h-5 w-5 text-sky-600" />
                      Set Up My Home / Family Doctor Auto-Recognition
                    </h2>
                    <p className="text-xs text-slate-500 mt-1">
                      Designate your trusted Family/Home Doctor so general-case
                      visits automatically recognize your identity, medical
                      history, allergies, and personal care ideologies.
                    </p>
                  </div>
                  <span className="font-mono text-xs font-bold px-3 py-1 rounded-full bg-sky-100 text-sky-800">
                    {patient.recognition_code}
                  </span>
                </div>

                <form
                  onSubmit={handleSaveHomeDoctorSetup}
                  className="space-y-4 text-xs"
                >
                  <label className="flex items-center justify-between p-3.5 rounded-xl bg-emerald-50/60 border border-emerald-200 cursor-pointer">
                    <div>
                      <div className="font-bold text-emerald-950 text-sm">
                        Enable Home Doctor Auto-Recognition System
                      </div>
                      <div className="text-emerald-800 mt-0.5">
                        Automatically route my general-case appointments to my
                        Home Doctor with Priority recognition &amp; attached
                        care preferences
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={hdForm.home_doctor_auto_recognize}
                      onChange={(e) =>
                        setHdForm({
                          ...hdForm,
                          home_doctor_auto_recognize: e.target.checked,
                        })
                      }
                      className="h-5 w-5 accent-emerald-600"
                    />
                  </label>

                  <div className="grid sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        My Designated Home / Family Doctor *
                      </label>
                      <select
                        value={hdForm.primary_doctor_id}
                        onChange={(e) =>
                          setHdForm({
                            ...hdForm,
                            primary_doctor_id: Number(e.target.value),
                          })
                        }
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white font-medium"
                      >
                        {doctors.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.full_name} — {d.department}
                          </option>
                        ))}
                      </select>
                      <p className="text-[11px] text-slate-500 mt-1">
                        Only your selected Home Doctor can view and manage your
                        longitudinal panel dossier.
                      </p>
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Preferred General-Case Consultation Style
                      </label>
                      <select
                        value={hdForm.preferred_general_channel}
                        onChange={(e) =>
                          setHdForm({
                            ...hdForm,
                            preferred_general_channel: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white"
                      >
                        <option>
                          Morning OPD / Quick Family-Doctor General Consult
                        </option>
                        <option>
                          Evening Post-Work Family-Doctor Slot
                        </option>
                        <option>
                          Same-Day Fever / Acute General Case Priority
                        </option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1 flex items-center gap-1.5">
                      <HeartHandshake className="h-3.5 w-3.5 text-sky-600" />
                      My Health Ideologies, Care Philosophy &amp; Preferences
                      (Shared with Home Doctor)
                    </label>
                    <textarea
                      rows={3}
                      value={hdForm.care_ideologies}
                      onChange={(e) =>
                        setHdForm({
                          ...hdForm,
                          care_ideologies: e.target.value,
                        })
                      }
                      placeholder="e.g. Prefer conservative lifestyle/diet guidance first before strong antibiotics; vegetarian capsule preference; prefer plain-language instructions..."
                      className="w-full px-3 py-2 rounded-xl border border-slate-300"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Emergency / Family Contact Person
                    </label>
                    <input
                      value={hdForm.emergency_contact}
                      onChange={(e) =>
                        setHdForm({
                          ...hdForm,
                          emergency_contact: e.target.value,
                        })
                      }
                      placeholder="Family member name & phone number"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300"
                    />
                  </div>

                  <div className="flex justify-end gap-3 pt-2">
                    <button
                      type="button"
                      onClick={openQuickHomeDoctorGeneralCall}
                      className="px-4 py-2 rounded-xl border border-sky-300 bg-sky-50 hover:bg-sky-100 text-sky-800 font-semibold"
                    >
                      Book General Case Now
                    </button>
                    <button
                      type="submit"
                      disabled={savingHd}
                      className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-semibold"
                    >
                      <Save className="h-3.5 w-3.5" />
                      {savingHd
                        ? 'Saving...'
                        : 'Save Auto-Recognition Settings'}
                    </button>
                  </div>
                </form>
              </div>

              {/* What Your Home Doctor Recognizes Card */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 h-fit text-xs">
                <h3 className="font-bold text-slate-900 text-sm">
                  Auto-Recognized Profile Summary
                </h3>
                <p className="text-slate-500">
                  When you request a general visit, our system automatically
                  matches your MRN, phone, and email to attach this context for{' '}
                  <strong>{patient.primary_doctor_name}</strong>:
                </p>

                <div className="space-y-2.5 bg-slate-50 rounded-xl p-3.5 border border-slate-200">
                  <div>
                    <span className="text-slate-400 block text-[11px]">
                      Recognition Token &amp; MRN
                    </span>
                    <strong className="font-mono text-slate-900">
                      {patient.recognition_code} &bull; {patient.mrn}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[11px]">
                      Verified Phone &amp; Email
                    </span>
                    <strong className="text-slate-800">
                      {patient.phone} &bull; {patient.email}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[11px]">
                      Drug Allergies &amp; Blood Group
                    </span>
                    <strong className="text-rose-700">
                      {patient.allergies} ({patient.blood_group})
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[11px]">
                      Baseline Conditions
                    </span>
                    <span className="text-slate-800">
                      {patient.chronic_conditions}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* MY PRESCRIPTIONS & STOCK AVAILABILITY TAB */}
          {activeTab === 'prescriptions' && (
            <div className="space-y-4">
              <div className="bg-white p-4 rounded-2xl border border-slate-200">
                <h2 className="text-sm font-bold text-slate-900">
                  My Medical Prescriptions &amp; Pharmacy Stock Availability
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Read-only access to your prescribed medicines and live
                  pharmacy availability status. Enable restock notifications for
                  any out-of-stock item.
                </p>
              </div>

              <div className="space-y-4">
                {prescriptions.map((rx) => (
                  <div
                    key={rx.id}
                    className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-100">
                      <div>
                        <div className="flex items-center gap-2.5">
                          <span className="font-mono font-bold text-sm text-sky-700">
                            {rx.rx_number}
                          </span>
                          <span className="font-bold text-sm text-slate-900">
                            {rx.diagnosis_summary}
                          </span>
                        </div>
                        <div className="text-xs text-slate-500 mt-1">
                          Prescribed by <strong>{rx.doctor_name}</strong> (
                          {rx.doctor_department})
                        </div>
                        {rx.notes && (
                          <div className="text-xs text-slate-700 mt-1">
                            <strong>Doctor Advice:</strong> {rx.notes}
                          </div>
                        )}
                      </div>

                      <span
                        className={`text-xs font-semibold px-3 py-1 rounded-full ${
                          rx.status === 'DISPENSED'
                            ? 'bg-emerald-100 text-emerald-800'
                            : rx.status === 'PARTIALLY_DISPENSED'
                            ? 'bg-blue-100 text-blue-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {rx.status.replace('_', ' ')}
                      </span>
                    </div>

                    <div className="grid sm:grid-cols-2 gap-3">
                      {rx.items.map((item) => (
                        <div
                          key={item.id}
                          className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-col justify-between gap-3 text-xs"
                        >
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="font-bold text-slate-900 text-sm">
                                  {item.medicine_name} ({item.strength})
                                </div>
                                <div className="text-slate-500">
                                  {item.generic_name} &bull; {item.dosage_form}
                                </div>
                              </div>

                              <span
                                className={`shrink-0 text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${
                                  item.pharmacy_availability === 'AVAILABLE'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : item.pharmacy_availability === 'LOW_STOCK'
                                    ? 'bg-amber-100 text-amber-800'
                                    : 'bg-rose-100 text-rose-800'
                                }`}
                              >
                                {item.pharmacy_availability === 'AVAILABLE'
                                  ? 'In Stock at Pharmacy'
                                  : item.pharmacy_availability === 'LOW_STOCK'
                                  ? 'Limited Stock'
                                  : 'Out of Stock'}
                              </span>
                            </div>

                            <div className="mt-2 text-slate-700">
                              <strong>Dosage:</strong> {item.dosage_instruction}{' '}
                              ({item.duration_days} days)
                            </div>
                            <div className="text-slate-500 mt-0.5">
                              Received: {item.quantity_dispensed} of{' '}
                              {item.quantity_prescribed} units
                            </div>
                          </div>

                          {item.pharmacy_availability === 'OUT_OF_STOCK' && (
                            <div className="pt-2 border-t border-slate-200 flex items-center justify-between">
                              {item.waiting_restock_alert ? (
                                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-800">
                                  <BellRing className="h-3.5 w-3.5 text-amber-600" />
                                  SMS &amp; Email Restock Alert Active
                                </span>
                              ) : (
                                <button
                                  onClick={() =>
                                    handleSubscribeRestock(
                                      item.medicine_id,
                                      rx.id
                                    )
                                  }
                                  className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-semibold text-xs"
                                >
                                  Notify Me When Stock Arrives
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>

                    {rx.pharmacist_notes && (
                      <div className="text-xs text-indigo-900 bg-indigo-50/70 border border-indigo-100 rounded-xl px-3.5 py-2">
                        <strong>Pharmacist Guidance:</strong>{' '}
                        {rx.pharmacist_notes}
                      </div>
                    )}
                  </div>
                ))}

                {prescriptions.length === 0 && (
                  <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
                    You do not have any prescriptions on file yet.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* APPOINTMENTS TAB */}
          {activeTab === 'appointments' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    My Doctor Appointments
                  </h2>
                  <p className="text-xs text-slate-500">
                    Home-Doctor general cases are flagged Priority for Hospital
                    Administrator slot confirmation
                  </p>
                </div>
                <button
                  onClick={() => setShowBookModal(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold"
                >
                  <CalendarPlus className="h-4 w-4" />
                  Book Appointment
                </button>
              </div>

              <div className="space-y-3">
                {appointments.map((a) => (
                  <div
                    key={a.id}
                    className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Stethoscope className="h-4 w-4 text-sky-600" />
                        <span className="font-bold text-sm text-slate-900">
                          {a.doctor_name}
                        </span>
                        <span className="text-xs text-slate-500">
                          ({a.doctor_department})
                        </span>
                        <span className="text-xs px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                          {a.visit_type}
                        </span>
                        {Number(a.is_home_doctor_general_case) === 1 && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-teal-100 text-teal-800">
                            <Sparkles className="h-3 w-3" />
                            Home-Doctor Auto-Recognized
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-700">
                        <strong>Reason:</strong> {a.chief_complaint}
                      </div>
                      <div className="text-xs text-slate-500 flex flex-wrap items-center gap-3">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5" />
                          {new Date(a.scheduled_at).toLocaleString([], {
                            dateStyle: 'medium',
                            timeStyle: 'short',
                          })}
                        </span>
                        {a.next_followup_date && (
                          <span className="text-teal-700 font-semibold">
                            Doctor Advised Follow-up: {a.next_followup_date}
                          </span>
                        )}
                      </div>
                      {a.admin_notes && (
                        <div className="text-xs text-indigo-800 bg-indigo-50/70 border border-indigo-100 rounded-lg px-3 py-1.5 mt-1.5">
                          <strong>Administrator Confirmation Note:</strong>{' '}
                          {a.admin_notes}
                        </div>
                      )}
                    </div>

                    <div className="shrink-0">
                      <span
                        className={`inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-full ${
                          a.status === 'PENDING_ADMIN_APPROVAL'
                            ? 'bg-amber-100 text-amber-800 border border-amber-200'
                            : a.status === 'SCHEDULED'
                            ? 'bg-emerald-100 text-emerald-800'
                            : a.status === 'COMPLETED'
                            ? 'bg-teal-100 text-teal-800'
                            : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {a.status === 'PENDING_ADMIN_APPROVAL'
                          ? 'Awaiting Admin Confirmation'
                          : a.status === 'SCHEDULED'
                          ? 'Confirmed by Admin'
                          : a.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* NOTIFICATIONS TAB */}
          {activeTab === 'notifications' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200">
                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    { id: 'ALL', label: 'All Alerts' },
                    { id: 'STOCK_ARRIVED', label: 'Pharmacy Restock Arrived' },
                    { id: 'DOSAGE_REMINDER', label: 'Dosage Reminders' },
                    {
                      id: 'APPOINTMENT_UPDATE',
                      label: 'Appointments & Home-Doctor ID',
                    },
                    { id: 'PRESCRIPTION_ISSUED', label: 'New Prescriptions' },
                  ].map((f) => (
                    <button
                      key={f.id}
                      onClick={() => setNotifFilter(f.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                        notifFilter === f.id
                          ? 'bg-sky-600 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                {unreadNotifs > 0 && (
                  <button
                    onClick={handleMarkNotificationsRead}
                    className="text-xs font-semibold text-sky-700 hover:underline"
                  >
                    Mark all as read
                  </button>
                )}
              </div>

              <div className="space-y-3">
                {filteredNotifs.map((n) => (
                  <div
                    key={n.id}
                    className={`bg-white rounded-2xl border p-5 space-y-2.5 ${
                      n.category === 'STOCK_ARRIVED'
                        ? 'border-emerald-300 bg-emerald-50/20'
                        : 'border-slate-200'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {n.category === 'STOCK_ARRIVED' ? (
                          <PackageCheck className="h-4 w-4 text-emerald-600" />
                        ) : n.category === 'DOSAGE_REMINDER' ? (
                          <Pill className="h-4 w-4 text-sky-600" />
                        ) : (
                          <BellRing className="h-4 w-4 text-indigo-600" />
                        )}
                        <span className="font-bold text-sm text-slate-900">
                          {n.title}
                        </span>
                        {n.is_read === 0 && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-700">
                            NEW
                          </span>
                        )}
                      </div>
                      <span className="text-xs text-slate-400">
                        {n.created_at}
                      </span>
                    </div>

                    <p className="text-xs text-slate-700 leading-relaxed">
                      {n.message}
                    </p>

                    <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-medium">
                        <Smartphone className="h-3.5 w-3.5 text-emerald-600" />
                        SMS to {n.phone_recipient || 'N/A'}:{' '}
                        <strong>{n.sms_status.replace(/_/g, ' ')}</strong>
                      </span>
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-medium">
                        <Mail className="h-3.5 w-3.5 text-sky-600" />
                        Email to {n.email_recipient || 'N/A'}:{' '}
                        <strong>{n.email_status.replace(/_/g, ' ')}</strong>
                      </span>
                    </div>

                    {n.sms_payload && (
                      <div className="text-[11px] font-mono text-slate-600 bg-slate-50 rounded-lg px-3 py-2 border border-slate-200/80">
                        SMS Text: {n.sms_payload}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </main>
      </div>

      {/* MODAL: Patient Appointment Request (Supports Home Doctor Auto-Recognition) */}
      {showBookModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Request Doctor Consultation
                </h2>
                <p className="text-xs text-slate-500">
                  Auto-recognizes your Home Doctor &amp; sends for Admin slot
                  confirmation
                </p>
              </div>
              <button
                onClick={() => setShowBookModal(false)}
                className="p-1 rounded-lg hover:bg-slate-100"
              >
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>

            <form
              onSubmit={handleBookAppointment}
              className="space-y-3.5 text-xs"
            >
              {patient?.primary_doctor_id && (
                <label className="flex items-center justify-between p-3 rounded-xl bg-teal-50 border border-teal-200 cursor-pointer">
                  <div>
                    <div className="font-bold text-teal-950 flex items-center gap-1.5">
                      <Sparkles className="h-3.5 w-3.5 text-teal-700" />
                      Use Home-Doctor Auto-Recognition (
                      {patient.recognition_code})
                    </div>
                    <div className="text-[11px] text-teal-800 mt-0.5">
                      Auto-routes to {patient.primary_doctor_name} with your
                      medical history &amp; care ideologies attached as Priority
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={bookForm.use_home_doctor_recognition}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setBookForm({
                        ...bookForm,
                        use_home_doctor_recognition: checked,
                        doctor_id: checked
                          ? patient.primary_doctor_id || bookForm.doctor_id
                          : bookForm.doctor_id,
                        visit_type: checked
                          ? 'Home-Doctor General Case'
                          : 'Outpatient Consultation',
                      });
                    }}
                    className="h-4 w-4 accent-teal-600"
                  />
                </label>
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Doctor *
                </label>
                <select
                  required
                  disabled={bookForm.use_home_doctor_recognition}
                  value={bookForm.doctor_id}
                  onChange={(e) =>
                    setBookForm({
                      ...bookForm,
                      doctor_id: Number(e.target.value),
                    })
                  }
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white disabled:bg-slate-100"
                >
                  {doctors.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.full_name} — {d.department}
                      {patient?.primary_doctor_id === d.id
                        ? ' (Your Recognized Home Doctor)'
                        : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Visit Type
                  </label>
                  <select
                    value={bookForm.visit_type}
                    onChange={(e) =>
                      setBookForm({ ...bookForm, visit_type: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                  >
                    <option>Home-Doctor General Case</option>
                    <option>Follow-up Visit</option>
                    <option>Outpatient Consultation</option>
                    <option>Chronic Care Review</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Preferred Date &amp; Time *
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={bookForm.scheduled_at}
                    onChange={(e) =>
                      setBookForm({ ...bookForm, scheduled_at: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  General Case Symptoms / Reason *
                </label>
                <textarea
                  required
                  rows={3}
                  value={bookForm.chief_complaint}
                  onChange={(e) =>
                    setBookForm({
                      ...bookForm,
                      chief_complaint: e.target.value,
                    })
                  }
                  placeholder="e.g. Mild fever and sore throat since yesterday, or routine family-doctor check-in..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>

              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900">
                <strong>Confirmation Workflow:</strong> Hospital Administration
                will confirm your slot (marked{' '}
                <em>
                  {bookForm.use_home_doctor_recognition
                    ? 'Priority Home-Doctor Patient'
                    : 'Standard Request'}
                </em>
                ) and send confirmation to your Phone SMS &amp; Email.
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowBookModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 font-semibold text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-semibold"
                >
                  Submit Request
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
