'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
  Activity,
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ClipboardList,
  FilePlus2,
  HeartPulse,
  LogOut,
  Pill,
  Plus,
  RefreshCw,
  Search,
  Snowflake,
  Stethoscope,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type {
  AuthUser,
  Consultation,
  Medicine,
  Patient,
  Prescription,
} from '@/lib/types';

type DoctorTab = 'overview' | 'patients' | 'consultations' | 'prescriptions';

interface DraftRxItem {
  medicine_id: number;
  dosage_instruction: string;
  duration_days: number;
  quantity_prescribed: number;
}

export default function DoctorPortalClient({ user }: { user: AuthUser }) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<DoctorTab>('overview');
  const [patients, setPatients] = useState<Patient[]>([]);
  const [consultations, setConsultations] = useState<Consultation[]>([]);
  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [prescriptions, setPrescriptions] = useState<Prescription[]>([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Filters & Modals
  const [patientQuery, setPatientQuery] = useState('');
  const [consultFilter, setConsultFilter] = useState<string>('ALL');
  const [showNewPatientModal, setShowNewPatientModal] = useState(false);
  const [showNewConsultModal, setShowNewConsultModal] = useState(false);
  const [showNewRxModal, setShowNewRxModal] = useState(false);

  // New Patient Form
  const [patForm, setPatForm] = useState({
    full_name: '',
    date_of_birth: '1980-06-15',
    gender: 'Female',
    blood_group: 'O+',
    phone: '',
    email: '',
    address: '',
    allergies: 'None known',
    chronic_conditions: 'None',
  });

  // New Consultation Form
  const [consultForm, setConsultForm] = useState({
    patient_id: 0,
    visit_type: 'Outpatient Consultation',
    scheduled_at: new Date().toISOString().slice(0, 16),
    status: 'SCHEDULED',
    chief_complaint: '',
    diagnosis: '',
    vitals_bp: '120/80 mmHg',
    vitals_hr: '76',
    vitals_temp: '98.6',
    clinical_notes: '',
    next_followup_date: '',
  });

  // New E-Prescription Form
  const [rxForm, setRxForm] = useState<{
    patient_id: number;
    diagnosis_summary: string;
    notes: string;
    items: DraftRxItem[];
  }>({
    patient_id: 0,
    diagnosis_summary: '',
    notes: '',
    items: [
      {
        medicine_id: 0,
        dosage_instruction: '1 tablet twice daily after meals',
        duration_days: 5,
        quantity_prescribed: 10,
      },
    ],
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [patRes, conRes, medRes, rxRes] = await Promise.all([
        fetch('/api/patients'),
        fetch('/api/consultations'),
        fetch('/api/medicines'),
        fetch('/api/prescriptions'),
      ]);

      const [patData, conData, medData, rxData] = await Promise.all([
        patRes.json(),
        conRes.json(),
        medRes.json(),
        rxRes.json(),
      ]);

      if (patData.patients) setPatients(patData.patients);
      if (conData.consultations) setConsultations(conData.consultations);
      if (medData.medicines) setMedicines(medData.medicines);
      if (rxData.prescriptions) setPrescriptions(rxData.prescriptions);
    } catch {
      setBanner({
        type: 'error',
        message: 'Failed to refresh clinical data.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleLogout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/login?role=DOCTOR');
    router.refresh();
  }

  async function handleCreatePatient(e: React.FormEvent) {
    e.preventDefault();
    setBanner(null);
    const res = await fetch('/api/patients', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patForm),
    });
    const data = await res.json();
    if (!res.ok) {
      setBanner({ type: 'error', message: data.error || 'Could not register patient.' });
      return;
    }
    setShowNewPatientModal(false);
    setPatForm({
      full_name: '',
      date_of_birth: '1980-06-15',
      gender: 'Female',
      blood_group: 'O+',
      phone: '',
      email: '',
      address: '',
      allergies: 'None known',
      chronic_conditions: 'None',
    });
    setBanner({
      type: 'success',
      message: `Patient ${data.patient.full_name} registered (${data.patient.mrn}).`,
    });
    loadData();
  }

  async function handleCreateConsultation(e: React.FormEvent) {
    e.preventDefault();
    setBanner(null);
    const res = await fetch('/api/consultations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...consultForm,
        patient_id: Number(consultForm.patient_id),
        scheduled_at: new Date(consultForm.scheduled_at).toISOString(),
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setBanner({ type: 'error', message: data.error || 'Could not save consultation.' });
      return;
    }
    setShowNewConsultModal(false);
    setBanner({
      type: 'success',
      message: 'Consultation scheduled and clinical encounter saved.',
    });
    loadData();
  }

  async function handleUpdateConsultationStatus(id: number, status: string) {
    const res = await fetch('/api/consultations', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, status }),
    });
    if (res.ok) {
      setBanner({
        type: 'success',
        message: `Consultation marked as ${status.replace('_', ' ')}.`,
      });
      loadData();
    }
  }

  async function handleCreatePrescription(e: React.FormEvent) {
    e.preventDefault();
    setBanner(null);
    const validItems = rxForm.items.filter((i) => i.medicine_id > 0);
    if (!rxForm.patient_id || validItems.length === 0) {
      setBanner({
        type: 'error',
        message: 'Please select a patient and at least one medicine.',
      });
      return;
    }

    const res = await fetch('/api/prescriptions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        patient_id: rxForm.patient_id,
        diagnosis_summary: rxForm.diagnosis_summary,
        notes: rxForm.notes,
        items: validItems,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setBanner({ type: 'error', message: data.error || 'Failed to issue prescription.' });
      return;
    }
    setShowNewRxModal(false);
    setRxForm({
      patient_id: 0,
      diagnosis_summary: '',
      notes: '',
      items: [
        {
          medicine_id: medicines[0]?.id || 0,
          dosage_instruction: '1 tablet twice daily after meals',
          duration_days: 5,
          quantity_prescribed: 10,
        },
      ],
    });
    setBanner({
      type: 'success',
      message: `E-Prescription ${data.rx_number} sent to Pharmacy Dispensing Queue.`,
    });
    loadData();
  }

  function openQuickPrescribe(patientId: number, diagnosis = '') {
    setRxForm({
      patient_id: patientId,
      diagnosis_summary: diagnosis,
      notes: '',
      items: [
        {
          medicine_id: medicines[0]?.id || 0,
          dosage_instruction: '1 tablet twice daily after meals',
          duration_days: 5,
          quantity_prescribed: 10,
        },
      ],
    });
    setShowNewRxModal(true);
  }

  function openQuickConsult(patientId: number) {
    setConsultForm((prev) => ({
      ...prev,
      patient_id: patientId,
      chief_complaint: '',
      diagnosis: '',
      clinical_notes: '',
    }));
    setShowNewConsultModal(true);
  }

  const filteredPatients = patients.filter((p) => {
    if (!patientQuery.trim()) return true;
    const q = patientQuery.toLowerCase();
    return (
      p.full_name.toLowerCase().includes(q) ||
      p.mrn.toLowerCase().includes(q) ||
      p.phone.toLowerCase().includes(q) ||
      p.chronic_conditions.toLowerCase().includes(q)
    );
  });

  const filteredConsults = consultations.filter((c) =>
    consultFilter === 'ALL' ? true : c.status === consultFilter
  );

  const scheduledCount = consultations.filter(
    (c) => c.status === 'SCHEDULED' || c.status === 'IN_PROGRESS'
  ).length;
  const pendingRxCount = prescriptions.filter((r) => r.status === 'PENDING').length;
  const stockAlertMeds = medicines.filter((m) => m.stock_status !== 'IN_STOCK');

  const selectedRxPatient = patients.find((p) => p.id === Number(rxForm.patient_id));

  return (
    <div className="min-h-screen flex bg-slate-50">
      {/* Sidebar */}
      <aside className="w-64 bg-slate-900 text-slate-200 flex flex-col shrink-0 border-r border-slate-800">
        <div className="p-5 border-b border-slate-800 flex items-center gap-3">
          <div className="h-9 w-9 rounded-xl bg-teal-500 text-slate-950 flex items-center justify-center">
            <HeartPulse className="h-5 w-5 stroke-[2.5]" />
          </div>
          <div>
            <div className="font-bold text-white leading-tight">Health-Circle</div>
            <div className="text-[11px] text-teal-400 font-medium">
              Doctor Clinical Portal
            </div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          <button
            onClick={() => setActiveTab('overview')}
            className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition ${
              activeTab === 'overview'
                ? 'bg-teal-500/15 text-teal-300 border border-teal-500/30'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <Activity className="h-4 w-4" />
            Clinical Dashboard
          </button>

          <button
            onClick={() => setActiveTab('patients')}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition ${
              activeTab === 'patients'
                ? 'bg-teal-500/15 text-teal-300 border border-teal-500/30'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <span className="flex items-center gap-3">
              <Users className="h-4 w-4" />
              Patient Registry
            </span>
            <span className="text-xs px-2 py-0.5 rounded-full bg-slate-800 text-slate-300">
              {patients.length}
            </span>
          </button>

          <button
            onClick={() => setActiveTab('consultations')}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition ${
              activeTab === 'consultations'
                ? 'bg-teal-500/15 text-teal-300 border border-teal-500/30'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <span className="flex items-center gap-3">
              <Calendar className="h-4 w-4" />
              Consultations
            </span>
            {scheduledCount > 0 && (
              <span className="text-xs px-2 py-0.5 rounded-full bg-teal-500/20 text-teal-300">
                {scheduledCount}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('prescriptions')}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition ${
              activeTab === 'prescriptions'
                ? 'bg-teal-500/15 text-teal-300 border border-teal-500/30'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <span className="flex items-center gap-3">
              <Pill className="h-4 w-4" />
              E-Prescriptions
            </span>
            {pendingRxCount > 0 && (
              <span className="text-xs px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300">
                {pendingRxCount}
              </span>
            )}
          </button>
        </nav>

        <div className="p-4 border-t border-slate-800 space-y-3">
          <div className="rounded-xl bg-slate-800/80 p-3">
            <div className="text-xs font-semibold text-white truncate">
              {user.full_name}
            </div>
            <div className="text-[11px] text-teal-300 truncate">{user.sub_role}</div>
            <div className="text-[11px] text-slate-400 truncate mt-0.5">
              {user.department}
            </div>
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

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Header */}
        <header className="h-16 bg-white border-b border-slate-200 px-6 flex items-center justify-between sticky top-0 z-20">
          <div>
            <h1 className="text-lg font-bold text-slate-900">
              {activeTab === 'overview' && 'Clinical Care Overview'}
              {activeTab === 'patients' && 'Hospital Patient Registry'}
              {activeTab === 'consultations' && 'Consultations & Follow-up Schedule'}
              {activeTab === 'prescriptions' &&
                'E-Prescriptions & Live Pharmacy Availability'}
            </h1>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={loadData}
              className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 transition"
              title="Refresh live hospital data"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              onClick={() => setShowNewPatientModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition"
            >
              <UserPlus className="h-4 w-4 text-teal-600" />
              New Patient
            </button>
            <button
              onClick={() => {
                setConsultForm((p) => ({
                  ...p,
                  patient_id: patients[0]?.id || 0,
                }));
                setShowNewConsultModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition"
            >
              <Calendar className="h-4 w-4 text-teal-600" />
              Log Consultation
            </button>
            <button
              onClick={() => openQuickPrescribe(patients[0]?.id || 0)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-xs font-semibold text-white transition shadow-sm"
            >
              <FilePlus2 className="h-4 w-4" />
              Write E-Prescription
            </button>
          </div>
        </header>

        <main className="p-6 space-y-6 max-w-7xl w-full mx-auto">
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
              {/* KPI Grid */}
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white rounded-2xl border border-slate-200 p-5">
                  <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
                    <span>REGISTERED PATIENTS</span>
                    <Users className="h-4 w-4 text-teal-600" />
                  </div>
                  <div className="text-3xl font-bold text-slate-900 mt-2">
                    {patients.length}
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    Active MRNs with longitudinal records
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 p-5">
                  <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
                    <span>OPEN CONSULTATIONS</span>
                    <Stethoscope className="h-4 w-4 text-blue-600" />
                  </div>
                  <div className="text-3xl font-bold text-slate-900 mt-2">
                    {scheduledCount}
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    {consultations.filter((c) => c.status === 'COMPLETED').length}{' '}
                    completed encounters
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 p-5">
                  <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
                    <span>PHARMACY QUEUE RX</span>
                    <ClipboardList className="h-4 w-4 text-amber-600" />
                  </div>
                  <div className="text-3xl font-bold text-slate-900 mt-2">
                    {pendingRxCount}
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    Awaiting pharmacist dispensing
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 p-5">
                  <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
                    <span>FORMULARY STOCK ALERTS</span>
                    <AlertTriangle className="h-4 w-4 text-rose-600" />
                  </div>
                  <div className="text-3xl font-bold text-rose-600 mt-2">
                    {stockAlertMeds.length}
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    Low or out-of-stock pharmacy items
                  </div>
                </div>
              </div>

              <div className="grid lg:grid-cols-3 gap-6">
                {/* Upcoming / Recent Consultations */}
                <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                    <div>
                      <h2 className="font-bold text-slate-900 text-sm">
                        Consultation &amp; Follow-up Queue
                      </h2>
                      <p className="text-xs text-slate-500">
                        Manage outpatient visits and record planned follow-up dates
                      </p>
                    </div>
                    <button
                      onClick={() => setActiveTab('consultations')}
                      className="text-xs font-semibold text-teal-700 hover:underline"
                    >
                      View All
                    </button>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {consultations.slice(0, 5).map((c) => (
                      <div
                        key={c.id}
                        className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-sm text-slate-900">
                              {c.patient_name}
                            </span>
                            <span className="text-xs font-mono text-slate-500">
                              {c.patient_mrn}
                            </span>
                            <span
                              className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                                c.status === 'COMPLETED'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : c.status === 'NO_SHOW'
                                  ? 'bg-rose-100 text-rose-800'
                                  : 'bg-blue-100 text-blue-800'
                              }`}
                            >
                              {c.status}
                            </span>
                          </div>
                          <p className="text-xs text-slate-600 mt-1">
                            {c.chief_complaint}
                          </p>
                          <div className="flex flex-wrap items-center gap-3 mt-1.5 text-[11px] text-slate-500">
                            <span>
                              Visit:{' '}
                              {new Date(c.scheduled_at).toLocaleString([], {
                                dateStyle: 'medium',
                                timeStyle: 'short',
                              })}
                            </span>
                            {c.next_followup_date && (
                              <span className="text-teal-700 font-medium">
                                Next Follow-up: {c.next_followup_date}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {c.status === 'SCHEDULED' && (
                            <button
                              onClick={() =>
                                handleUpdateConsultationStatus(c.id, 'COMPLETED')
                              }
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-semibold transition"
                            >
                              Complete
                            </button>
                          )}
                          <button
                            onClick={() =>
                              openQuickPrescribe(c.patient_id, c.diagnosis || c.chief_complaint)
                            }
                            className="px-2.5 py-1.5 rounded-lg bg-teal-50 hover:bg-teal-100 text-teal-700 text-xs font-semibold transition"
                          >
                            Prescribe Rx
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Live Pharmacy Formulary Watch for Doctors */}
                <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200">
                    <h2 className="font-bold text-slate-900 text-sm">
                      Live Pharmacy Stock Advisory
                    </h2>
                    <p className="text-xs text-slate-500">
                      Real-time stock alerts synced from Pharmacy Admin
                    </p>
                  </div>
                  <div className="divide-y divide-slate-100 max-h-[380px] overflow-y-auto">
                    {medicines.map((m) => (
                      <div
                        key={m.id}
                        className="px-4 py-3 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-semibold text-slate-900 truncate">
                              {m.name} ({m.strength})
                            </span>
                            {m.requires_cold_chain === 1 && (
                              <Snowflake className="h-3.5 w-3.5 text-sky-500 shrink-0" />
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {m.generic_name} &bull; {m.dosage_form}
                          </div>
                        </div>
                        <span
                          className={`shrink-0 text-[11px] font-semibold px-2.5 py-1 rounded-full ${
                            m.stock_status === 'OUT_OF_STOCK'
                              ? 'bg-rose-100 text-rose-800'
                              : m.stock_status === 'LOW_STOCK'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {m.available_stock} {m.unit}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* PATIENTS TAB */}
          {activeTab === 'patients' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200">
                <div className="relative flex-1 max-w-md">
                  <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    type="text"
                    value={patientQuery}
                    onChange={(e) => setPatientQuery(e.target.value)}
                    placeholder="Search by patient name, MRN, phone, or chronic condition..."
                    className="w-full pl-10 pr-4 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:border-teal-600"
                  />
                </div>
                <button
                  onClick={() => setShowNewPatientModal(true)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold"
                >
                  <Plus className="h-4 w-4" />
                  Register New Patient
                </button>
              </div>

              <div className="grid md:grid-cols-2 gap-4">
                {filteredPatients.map((p) => (
                  <div
                    key={p.id}
                    className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="font-bold text-slate-900">
                              {p.full_name}
                            </h3>
                            <span className="text-xs font-mono px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                              {p.mrn}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {p.gender} &bull; DOB: {p.date_of_birth} &bull; Blood:{' '}
                            <strong>{p.blood_group}</strong> &bull; {p.phone}
                          </p>
                        </div>
                        {p.allergies &&
                          p.allergies.toLowerCase() !== 'none known' &&
                          p.allergies.toLowerCase() !== 'none' && (
                            <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-rose-100 text-rose-800 border border-rose-200">
                              Allergy: {p.allergies}
                            </span>
                          )}
                      </div>

                      <div className="mt-3 text-xs text-slate-700 bg-slate-50 rounded-xl p-3 border border-slate-100">
                        <span className="font-semibold text-slate-900">
                          Chronic Conditions / Clinical Tags:{' '}
                        </span>
                        {p.chronic_conditions}
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-3 border-t border-slate-100 text-xs">
                      <span className="text-slate-500">
                        Primary: {p.primary_doctor_name || user.full_name}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => openQuickConsult(p.id)}
                          className="px-3 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 font-semibold text-slate-700"
                        >
                          Schedule Visit
                        </button>
                        <button
                          onClick={() =>
                            openQuickPrescribe(p.id, p.chronic_conditions)
                          }
                          className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 font-semibold text-white"
                        >
                          Prescribe
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* CONSULTATIONS TAB */}
          {activeTab === 'consultations' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200">
                <div className="flex items-center gap-2">
                  {['ALL', 'SCHEDULED', 'COMPLETED', 'NO_SHOW'].map((st) => (
                    <button
                      key={st}
                      onClick={() => setConsultFilter(st)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                        consultFilter === st
                          ? 'bg-teal-600 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {st.replace('_', ' ')}
                    </button>
                  ))}
                </div>
                <button
                  onClick={() => {
                    setConsultForm((p) => ({
                      ...p,
                      patient_id: patients[0]?.id || 0,
                    }));
                    setShowNewConsultModal(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold"
                >
                  <Plus className="h-4 w-4" />
                  New Consultation
                </button>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase">
                      <th className="py-3 px-4">Patient</th>
                      <th className="py-3 px-4">Visit Schedule &amp; Type</th>
                      <th className="py-3 px-4">Complaint &amp; Diagnosis</th>
                      <th className="py-3 px-4">Vitals &amp; Follow-up</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {filteredConsults.map((c) => (
                      <tr key={c.id} className="hover:bg-slate-50/70">
                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-slate-900">
                            {c.patient_name}
                          </div>
                          <div className="text-slate-500 font-mono">
                            {c.patient_mrn}
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-medium text-slate-800">
                            {new Date(c.scheduled_at).toLocaleString([], {
                              dateStyle: 'medium',
                              timeStyle: 'short',
                            })}
                          </div>
                          <div className="text-slate-500">{c.visit_type}</div>
                        </td>
                        <td className="py-3.5 px-4 max-w-xs">
                          <div className="text-slate-800 font-medium">
                            {c.chief_complaint}
                          </div>
                          {c.diagnosis && (
                            <div className="text-teal-700 mt-0.5">
                              Dx: {c.diagnosis}
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="text-slate-600">
                            {c.vitals_bp || 'BP N/A'}
                            {c.vitals_hr ? ` • ${c.vitals_hr} bpm` : ''}
                          </div>
                          {c.next_followup_date && (
                            <div className="text-teal-700 font-semibold mt-0.5">
                              Follow-up: {c.next_followup_date}
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`px-2.5 py-1 rounded-full font-semibold text-[11px] ${
                              c.status === 'COMPLETED'
                                ? 'bg-emerald-100 text-emerald-800'
                                : c.status === 'NO_SHOW'
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-blue-100 text-blue-800'
                            }`}
                          >
                            {c.status}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right space-x-1.5">
                          {c.status === 'SCHEDULED' && (
                            <>
                              <button
                                onClick={() =>
                                  handleUpdateConsultationStatus(c.id, 'COMPLETED')
                                }
                                className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-semibold"
                              >
                                Complete
                              </button>
                              <button
                                onClick={() =>
                                  handleUpdateConsultationStatus(c.id, 'NO_SHOW')
                                }
                                className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold"
                              >
                                No-Show
                              </button>
                            </>
                          )}
                          <button
                            onClick={() =>
                              openQuickPrescribe(
                                c.patient_id,
                                c.diagnosis || c.chief_complaint
                              )
                            }
                            className="px-2.5 py-1 rounded-lg bg-teal-50 hover:bg-teal-100 text-teal-700 font-semibold"
                          >
                            Rx
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* PRESCRIPTIONS TAB */}
          {activeTab === 'prescriptions' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between bg-white p-4 rounded-2xl border border-slate-200">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    Issued E-Prescriptions &amp; Dispensing Status
                  </h2>
                  <p className="text-xs text-slate-500">
                    Synced in real time with the Hospital Pharmacy Dispensing Queue
                  </p>
                </div>
                <button
                  onClick={() => openQuickPrescribe(patients[0]?.id || 0)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold"
                >
                  <FilePlus2 className="h-4 w-4" />
                  New E-Prescription
                </button>
              </div>

              <div className="space-y-4">
                {prescriptions.map((rx) => (
                  <div
                    key={rx.id}
                    className="bg-white rounded-2xl border border-slate-200 p-5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-100">
                      <div>
                        <div className="flex items-center gap-2.5">
                          <span className="font-mono font-bold text-sm text-teal-700">
                            {rx.rx_number}
                          </span>
                          <span className="font-bold text-sm text-slate-900">
                            {rx.patient_name}
                          </span>
                          <span className="text-xs font-mono text-slate-500">
                            ({rx.patient_mrn})
                          </span>
                        </div>
                        <div className="text-xs text-slate-600 mt-1">
                          <strong>Diagnosis:</strong> {rx.diagnosis_summary} &bull;{' '}
                          <strong>Prescriber:</strong> {rx.doctor_name}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 text-xs font-semibold px-3 py-1 rounded-full ${
                            rx.status === 'DISPENSED'
                              ? 'bg-emerald-100 text-emerald-800'
                              : rx.status === 'PARTIALLY_DISPENSED'
                              ? 'bg-blue-100 text-blue-800'
                              : rx.status === 'CANCELLED'
                              ? 'bg-slate-200 text-slate-600'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {rx.status === 'DISPENSED' && (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          )}
                          {rx.status.replace('_', ' ')}
                        </span>
                      </div>
                    </div>

                    <div className="mt-3 grid sm:grid-cols-2 gap-2.5">
                      {rx.items.map((item) => (
                        <div
                          key={item.id}
                          className="p-3 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between text-xs"
                        >
                          <div>
                            <div className="font-semibold text-slate-900">
                              {item.medicine_name} ({item.strength})
                            </div>
                            <div className="text-slate-500 mt-0.5">
                              {item.dosage_instruction} &bull; {item.duration_days}{' '}
                              days
                            </div>
                          </div>
                          <div className="text-right shrink-0 ml-3">
                            <div className="font-semibold text-slate-800">
                              Dispensed: {item.quantity_dispensed} /{' '}
                              {item.quantity_prescribed}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              Pharmacy Stock: {item.available_stock}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>

                    {rx.pharmacist_notes && (
                      <div className="mt-3 text-xs text-indigo-800 bg-indigo-50/70 border border-indigo-100 rounded-xl px-3.5 py-2">
                        <strong>Pharmacist Fulfillment Note:</strong>{' '}
                        {rx.pharmacist_notes}
                        {rx.dispensed_by_name && ` — ${rx.dispensed_by_name}`}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </main>
      </div>

      {/* MODAL: Register New Patient */}
      {showNewPatientModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-slate-900">
                Register New Hospital Patient
              </h2>
              <button
                onClick={() => setShowNewPatientModal(false)}
                className="p-1 rounded-lg hover:bg-slate-100"
              >
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>
            <form onSubmit={handleCreatePatient} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Full Name *
                  </label>
                  <input
                    required
                    value={patForm.full_name}
                    onChange={(e) =>
                      setPatForm({ ...patForm, full_name: e.target.value })
                    }
                    placeholder="e.g. Nandan Hegde"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Date of Birth *
                  </label>
                  <input
                    type="date"
                    required
                    value={patForm.date_of_birth}
                    onChange={(e) =>
                      setPatForm({ ...patForm, date_of_birth: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Gender
                  </label>
                  <select
                    value={patForm.gender}
                    onChange={(e) =>
                      setPatForm({ ...patForm, gender: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                  >
                    <option>Female</option>
                    <option>Male</option>
                    <option>Other</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Blood Group
                  </label>
                  <select
                    value={patForm.blood_group}
                    onChange={(e) =>
                      setPatForm({ ...patForm, blood_group: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                  >
                    {['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'].map((bg) => (
                      <option key={bg}>{bg}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Phone *
                  </label>
                  <input
                    required
                    value={patForm.phone}
                    onChange={(e) =>
                      setPatForm({ ...patForm, phone: e.target.value })
                    }
                    placeholder="+91-98..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Known Drug Allergies
                </label>
                <input
                  value={patForm.allergies}
                  onChange={(e) =>
                    setPatForm({ ...patForm, allergies: e.target.value })
                  }
                  placeholder="e.g. Penicillin, Sulfa drugs, or None known"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Chronic Conditions / Baseline History
                </label>
                <input
                  value={patForm.chronic_conditions}
                  onChange={(e) =>
                    setPatForm({ ...patForm, chronic_conditions: e.target.value })
                  }
                  placeholder="e.g. Type 2 Diabetes, Hypertension"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowNewPatientModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 font-semibold text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold"
                >
                  Generate MRN &amp; Save
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: New Consultation */}
      {showNewConsultModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-slate-900">
                Schedule / Record Clinical Consultation
              </h2>
              <button
                onClick={() => setShowNewConsultModal(false)}
                className="p-1 rounded-lg hover:bg-slate-100"
              >
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>
            <form onSubmit={handleCreateConsultation} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Patient *
                </label>
                <select
                  required
                  value={consultForm.patient_id}
                  onChange={(e) =>
                    setConsultForm({
                      ...consultForm,
                      patient_id: Number(e.target.value),
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                >
                  <option value={0} disabled>
                    Select patient
                  </option>
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.full_name} ({p.mrn})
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
                    value={consultForm.visit_type}
                    onChange={(e) =>
                      setConsultForm({ ...consultForm, visit_type: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                  >
                    <option>Outpatient Consultation</option>
                    <option>Follow-up Visit</option>
                    <option>Chronic Care Review</option>
                    <option>Urgent Care</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Encounter Status
                  </label>
                  <select
                    value={consultForm.status}
                    onChange={(e) =>
                      setConsultForm({ ...consultForm, status: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                  >
                    <option value="SCHEDULED">SCHEDULED</option>
                    <option value="COMPLETED">COMPLETED</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Visit Date &amp; Time *
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={consultForm.scheduled_at}
                    onChange={(e) =>
                      setConsultForm({
                        ...consultForm,
                        scheduled_at: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Planned Next Follow-up Date
                  </label>
                  <input
                    type="date"
                    value={consultForm.next_followup_date}
                    onChange={(e) =>
                      setConsultForm({
                        ...consultForm,
                        next_followup_date: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Chief Complaint *
                </label>
                <input
                  required
                  value={consultForm.chief_complaint}
                  onChange={(e) =>
                    setConsultForm({
                      ...consultForm,
                      chief_complaint: e.target.value,
                    })
                  }
                  placeholder="Primary symptoms and duration"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Diagnosis
                  </label>
                  <input
                    value={consultForm.diagnosis}
                    onChange={(e) =>
                      setConsultForm({ ...consultForm, diagnosis: e.target.value })
                    }
                    placeholder="Working / confirmed diagnosis"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Blood Pressure
                  </label>
                  <input
                    value={consultForm.vitals_bp}
                    onChange={(e) =>
                      setConsultForm({ ...consultForm, vitals_bp: e.target.value })
                    }
                    placeholder="120/80 mmHg"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Clinical Plan &amp; Investigation Notes
                </label>
                <textarea
                  rows={2}
                  value={consultForm.clinical_notes}
                  onChange={(e) =>
                    setConsultForm({
                      ...consultForm,
                      clinical_notes: e.target.value,
                    })
                  }
                  placeholder="Clinical observations, lab investigations advised, care plan..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewConsultModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 font-semibold text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold"
                >
                  Save Consultation
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Write E-Prescription (Linked to Live Pharmacy Stock) */}
      {showNewRxModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-xl max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Write Hospital E-Prescription
                </h2>
                <p className="text-xs text-slate-500">
                  Live formulary stock is displayed next to each medication
                </p>
              </div>
              <button
                onClick={() => setShowNewRxModal(false)}
                className="p-1 rounded-lg hover:bg-slate-100"
              >
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>

            <form onSubmit={handleCreatePrescription} className="space-y-4 text-xs">
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Select Patient *
                  </label>
                  <select
                    required
                    value={rxForm.patient_id}
                    onChange={(e) =>
                      setRxForm({ ...rxForm, patient_id: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                  >
                    <option value={0} disabled>
                      Choose patient...
                    </option>
                    {patients.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.full_name} ({p.mrn})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Diagnosis Summary *
                  </label>
                  <input
                    required
                    value={rxForm.diagnosis_summary}
                    onChange={(e) =>
                      setRxForm({ ...rxForm, diagnosis_summary: e.target.value })
                    }
                    placeholder="Indication / Diagnosis"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
              </div>

              {selectedRxPatient &&
                selectedRxPatient.allergies.toLowerCase() !== 'none known' && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>
                      <strong>Patient Allergy Alert:</strong>{' '}
                      {selectedRxPatient.allergies}
                    </span>
                  </div>
                )}

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800">
                    Prescribed Medications
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setRxForm({
                        ...rxForm,
                        items: [
                          ...rxForm.items,
                          {
                            medicine_id: medicines[0]?.id || 0,
                            dosage_instruction: '1 tablet once daily',
                            duration_days: 5,
                            quantity_prescribed: 5,
                          },
                        ],
                      })
                    }
                    className="inline-flex items-center gap-1 text-teal-700 font-semibold hover:underline"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Medication Line
                  </button>
                </div>

                {rxForm.items.map((item, idx) => {
                  const med = medicines.find(
                    (m) => m.id === Number(item.medicine_id)
                  );
                  return (
                    <div
                      key={idx}
                      className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <select
                          value={item.medicine_id}
                          onChange={(e) => {
                            const updated = [...rxForm.items];
                            updated[idx].medicine_id = Number(e.target.value);
                            setRxForm({ ...rxForm, items: updated });
                          }}
                          className="flex-1 px-3 py-2 rounded-xl border border-slate-300 bg-white font-medium"
                        >
                          <option value={0}>Select hospital medicine...</option>
                          {medicines.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.name} ({m.strength} {m.dosage_form}) — [
                              {m.stock_status === 'OUT_OF_STOCK'
                                ? 'OUT OF STOCK: 0'
                                : `${m.available_stock} ${m.unit} avail`}
                              ]
                            </option>
                          ))}
                        </select>

                        {rxForm.items.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setRxForm({
                                ...rxForm,
                                items: rxForm.items.filter((_, i) => i !== idx),
                              })
                            }
                            className="p-2 text-rose-600 hover:bg-rose-50 rounded-lg"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>

                      {med && med.available_stock < item.quantity_prescribed && (
                        <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-lg">
                          Advisory: Prescribed quantity ({item.quantity_prescribed})
                          exceeds live unexpired pharmacy stock ({med.available_stock}{' '}
                          {med.unit}). Pharmacy supply chain restock will be required
                          for full fulfillment.
                        </div>
                      )}

                      <div className="grid sm:grid-cols-4 gap-2.5">
                        <div className="sm:col-span-2">
                          <label className="block text-[11px] text-slate-500 mb-0.5">
                            Dosage Instructions
                          </label>
                          <input
                            required
                            value={item.dosage_instruction}
                            onChange={(e) => {
                              const updated = [...rxForm.items];
                              updated[idx].dosage_instruction = e.target.value;
                              setRxForm({ ...rxForm, items: updated });
                            }}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-slate-500 mb-0.5">
                            Duration (Days)
                          </label>
                          <input
                            type="number"
                            min={1}
                            required
                            value={item.duration_days}
                            onChange={(e) => {
                              const updated = [...rxForm.items];
                              updated[idx].duration_days = Number(e.target.value);
                              setRxForm({ ...rxForm, items: updated });
                            }}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-slate-500 mb-0.5">
                            Total Qty
                          </label>
                          <input
                            type="number"
                            min={1}
                            required
                            value={item.quantity_prescribed}
                            onChange={(e) => {
                              const updated = [...rxForm.items];
                              updated[idx].quantity_prescribed = Number(
                                e.target.value
                              );
                              setRxForm({ ...rxForm, items: updated });
                            }}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Clinical &amp; Dispensing Instructions for Pharmacist
                </label>
                <input
                  value={rxForm.notes}
                  onChange={(e) => setRxForm({ ...rxForm, notes: e.target.value })}
                  placeholder="Optional counselling notes or substitution guidance"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewRxModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 font-semibold text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold"
                >
                  Transmit to Pharmacy Queue
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
