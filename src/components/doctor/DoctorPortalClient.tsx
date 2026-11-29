'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
  Activity,
  AlertTriangle,
  Brain,
  Calendar,
  CheckCircle2,
  ClipboardList,
  FilePlus2,
  FileText,
  Fingerprint,
  HeartHandshake,
  HeartPulse,
  Lock,
  LogOut,
  Mail,
  Phone,
  Pill,
  Plus,
  RefreshCw,
  Save,
  Search,
  Snowflake,
  Sparkles,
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

const emptyPatForm = {
  full_name: '',
  date_of_birth: '1984-06-15',
  gender: 'Female',
  blood_group: 'O+',
  phone: '',
  email: '',
  address: '',
  emergency_contact: '',
  allergies: 'None known',
  chronic_conditions: 'None',
  medical_history: '',
  prior_appointment_history: '',
  behavior_patterns: '',
  care_ideologies: '',
  general_case_notes: '',
  home_doctor_auto_recognize: true,
};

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

  // 360 Longitudinal Patient Dossier Modal
  const [dossierPatient, setDossierPatient] = useState<Patient | null>(null);
  const [dossierSaving, setDossierSaving] = useState(false);

  // New Patient Form
  const [patForm, setPatForm] = useState(emptyPatForm);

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
        message: 'Failed to refresh your clinical panel data.',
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
      setBanner({
        type: 'error',
        message: data.error || 'Could not register patient.',
      });
      return;
    }
    setShowNewPatientModal(false);
    setPatForm(emptyPatForm);
    setBanner({
      type: 'success',
      message: `Added ${data.patient.full_name} (${data.patient.mrn} • Auto-Recognition Token ${data.patient.recognition_code}) to your personal patient panel!`,
    });
    loadData();
  }

  async function handleSaveDossier(e: React.FormEvent) {
    e.preventDefault();
    if (!dossierPatient) return;
    setDossierSaving(true);
    setBanner(null);

    try {
      const res = await fetch('/api/patients', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(dossierPatient),
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner({
          type: 'error',
          message: data.error || 'Failed to save longitudinal profile.',
        });
        setDossierSaving(false);
        return;
      }
      setDossierPatient(data.patient);
      setBanner({
        type: 'success',
        message: `Saved updated medical history, behavior patterns & care ideologies for ${data.patient.full_name}.`,
      });
      loadData();
    } catch {
      setBanner({ type: 'error', message: 'Network error saving dossier.' });
    } finally {
      setDossierSaving(false);
    }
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
      setBanner({
        type: 'error',
        message: data.error || 'Could not save consultation.',
      });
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
      setBanner({
        type: 'error',
        message: data.error || 'Failed to issue prescription.',
      });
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
      message: `E-Prescription ${data.rx_number} sent to Pharmacy Queue & notified patient via SMS/Email.`,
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
      p.email.toLowerCase().includes(q) ||
      p.chronic_conditions.toLowerCase().includes(q) ||
      (p.medical_history || '').toLowerCase().includes(q) ||
      (p.behavior_patterns || '').toLowerCase().includes(q) ||
      (p.care_ideologies || '').toLowerCase().includes(q)
    );
  });

  const filteredConsults = consultations.filter((c) =>
    consultFilter === 'ALL' ? true : c.status === consultFilter
  );

  const scheduledCount = consultations.filter(
    (c) => c.status === 'SCHEDULED' || c.status === 'IN_PROGRESS'
  ).length;
  const pendingRxCount = prescriptions.filter(
    (r) => r.status === 'PENDING'
  ).length;
  const stockAlertMeds = medicines.filter(
    (m) => m.stock_status !== 'IN_STOCK'
  );
  const autoRecognizedCount = patients.filter(
    (p) => Number(p.home_doctor_auto_recognize) === 1
  ).length;

  const selectedRxPatient = patients.find(
    (p) => p.id === Number(rxForm.patient_id)
  );

  const dossierConsultations = dossierPatient
    ? consultations.filter((c) => c.patient_id === dossierPatient.id)
    : [];
  const dossierPrescriptions = dossierPatient
    ? prescriptions.filter((r) => Number((r as unknown as { patient_id: number }).patient_id) === dossierPatient.id)
    : [];

  return (
    <div className="min-h-screen flex bg-slate-50">
      {/* Sidebar */}
      <aside className="w-68 bg-slate-900 text-slate-200 flex flex-col shrink-0 border-r border-slate-800">
        <div className="p-5 border-b border-slate-800 flex items-center gap-3">
          <div className="h-9 w-9 rounded-xl bg-teal-500 text-slate-950 flex items-center justify-center">
            <HeartPulse className="h-5 w-5 stroke-[2.5]" />
          </div>
          <div>
            <div className="font-bold text-white leading-tight">
              Health-Circle
            </div>
            <div className="text-[11px] text-teal-400 font-medium">
              Personal Home-Doctor Portal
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
              My Panel Patients
            </span>
            <span className="text-xs px-2 py-0.5 rounded-full bg-slate-800 text-teal-300">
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
            <div className="text-[11px] text-teal-300 truncate">
              {user.sub_role}
            </div>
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
              {activeTab === 'overview' && 'My Clinical Panel & Continuity Overview'}
              {activeTab === 'patients' &&
                'My Isolated Patient List, Medical History & Behavioral Profiles'}
              {activeTab === 'consultations' &&
                'Confirmed Consultations & Home-Doctor General Cases'}
              {activeTab === 'prescriptions' &&
                'E-Prescriptions & Live Pharmacy Availability'}
            </h1>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={loadData}
              className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 transition"
              title="Refresh panel data"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              onClick={() => setShowNewPatientModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-teal-300 bg-teal-50/60 hover:bg-teal-100/70 text-xs font-semibold text-teal-800 transition"
            >
              <UserPlus className="h-4 w-4 text-teal-700" />
              Add Patient to My Panel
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
          {/* Strict Per-Doctor Isolation Strip */}
          <div className="bg-teal-50/70 border border-teal-200 rounded-2xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-teal-900">
            <div className="flex items-center gap-2">
              <Lock className="h-4 w-4 text-teal-700 shrink-0" />
              <span>
                <strong>Strict Doctor-Patient Isolation Active:</strong> You
                exclusively view and manage patients assigned to{' '}
                <strong>{user.full_name}</strong>, including their behavioral
                patterns, care ideologies, and Home-Doctor general-case context.
              </span>
            </div>
            <span className="inline-flex items-center gap-1 font-semibold text-teal-800">
              <Fingerprint className="h-3.5 w-3.5" /> {autoRecognizedCount}/
              {patients.length} Home-Doctor Auto-Recognized
            </span>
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
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white rounded-2xl border border-slate-200 p-5">
                  <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
                    <span>MY PANEL PATIENTS</span>
                    <Users className="h-4 w-4 text-teal-600" />
                  </div>
                  <div className="text-3xl font-bold text-slate-900 mt-2">
                    {patients.length}
                  </div>
                  <div className="text-xs text-teal-700 mt-1">
                    {autoRecognizedCount} with Home-Doctor Auto-Recognition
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
                    {
                      consultations.filter((c) => c.status === 'COMPLETED')
                        .length
                    }{' '}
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
                    For your panel patients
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
                {/* Upcoming / Recent Consultations with Behavioral Context */}
                <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                    <div>
                      <h2 className="font-bold text-slate-900 text-sm">
                        My Confirmed Consultations &amp; Family-Doctor Visits
                      </h2>
                      <p className="text-xs text-slate-500">
                        Includes auto-attached patient behavioral &amp;
                        care-ideology recall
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
                        className="p-4 flex flex-col justify-between gap-2.5 hover:bg-slate-50/70"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold text-sm text-slate-900">
                                {c.patient_name}
                              </span>
                              <span className="text-xs font-mono text-slate-500">
                                {c.patient_mrn}
                              </span>
                              {Number(c.is_home_doctor_general_case) === 1 && (
                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-teal-100 text-teal-800">
                                  <Sparkles className="h-3 w-3" />
                                  Home-Doctor Auto-Recognized
                                </span>
                              )}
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
                            <p className="text-xs text-slate-700 mt-1">
                              {c.chief_complaint}
                            </p>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {c.status === 'SCHEDULED' && (
                              <button
                                onClick={() =>
                                  handleUpdateConsultationStatus(
                                    c.id,
                                    'COMPLETED'
                                  )
                                }
                                className="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-semibold transition"
                              >
                                Complete
                              </button>
                            )}
                            <button
                              onClick={() =>
                                openQuickPrescribe(
                                  c.patient_id,
                                  c.diagnosis || c.chief_complaint
                                )
                              }
                              className="px-2.5 py-1.5 rounded-lg bg-teal-50 hover:bg-teal-100 text-teal-700 text-xs font-semibold transition"
                            >
                              Prescribe Rx
                            </button>
                          </div>
                        </div>

                        {(c.auto_recognized_snapshot ||
                          c.patient_behavior_patterns ||
                          c.patient_care_ideologies) && (
                          <div className="text-[11px] text-slate-600 bg-slate-50 rounded-xl px-3 py-2 border border-slate-200/80">
                            <strong className="text-teal-800">
                              Family-Doctor Behavioral &amp; Ideology Context:
                            </strong>{' '}
                            {c.auto_recognized_snapshot ||
                              `${c.patient_behavior_patterns || ''} ${
                                c.patient_care_ideologies
                                  ? `• Ideology: ${c.patient_care_ideologies}`
                                  : ''
                              }`}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Live Pharmacy Formulary Watch */}
                <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200">
                    <h2 className="font-bold text-slate-900 text-sm">
                      Live Pharmacy Stock Advisory
                    </h2>
                    <p className="text-xs text-slate-500">
                      Real-time stock synced from Pharmacy Admin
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

          {/* MY PANEL PATIENTS TAB */}
          {activeTab === 'patients' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200">
                <div className="relative flex-1 max-w-lg">
                  <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    type="text"
                    value={patientQuery}
                    onChange={(e) => setPatientQuery(e.target.value)}
                    placeholder="Search my patients by name, MRN, phone, medical history, behavior, or ideology..."
                    className="w-full pl-10 pr-4 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:border-teal-600"
                  />
                </div>
                <button
                  onClick={() => setShowNewPatientModal(true)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold"
                >
                  <Plus className="h-4 w-4" />
                  Add New Patient to My Panel
                </button>
              </div>

              <div className="grid md:grid-cols-2 gap-4">
                {filteredPatients.map((p) => (
                  <div
                    key={p.id}
                    className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-4 shadow-2xs"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-bold text-slate-900">
                              {p.full_name}
                            </h3>
                            <span className="text-xs font-mono px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                              {p.mrn}
                            </span>
                            {Number(p.home_doctor_auto_recognize) === 1 && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-teal-100 text-teal-800">
                                <Fingerprint className="h-3 w-3" />
                                {p.recognition_code || 'Auto-ID'}
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-500 mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5">
                            <span>
                              {p.gender} &bull; DOB: {p.date_of_birth} &bull;{' '}
                              <strong>{p.blood_group}</strong>
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Phone className="h-3 w-3" /> {p.phone}
                            </span>
                            {p.email && (
                              <span className="inline-flex items-center gap-1">
                                <Mail className="h-3 w-3" /> {p.email}
                              </span>
                            )}
                          </div>
                        </div>

                        {p.allergies &&
                          p.allergies.toLowerCase() !== 'none known' &&
                          p.allergies.toLowerCase() !== 'none' && (
                            <span className="shrink-0 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-rose-100 text-rose-800 border border-rose-200">
                              Allergy: {p.allergies}
                            </span>
                          )}
                      </div>

                      <div className="text-xs text-slate-700 bg-slate-50 rounded-xl p-3 border border-slate-100 space-y-1">
                        <div>
                          <strong className="text-slate-900">
                            Chronic Conditions:
                          </strong>{' '}
                          {p.chronic_conditions}
                        </div>
                        {p.medical_history && (
                          <div className="text-slate-600">
                            <strong className="text-slate-800">
                              Medical History:
                            </strong>{' '}
                            {p.medical_history}
                          </div>
                        )}
                      </div>

                      {/* Behavioral Patterns & Care Ideologies Preview */}
                      {(p.behavior_patterns || p.care_ideologies) && (
                        <div className="rounded-xl bg-teal-50/50 border border-teal-100 p-3 text-xs space-y-1.5">
                          {p.behavior_patterns && (
                            <div className="flex items-start gap-2 text-slate-700">
                              <Brain className="h-3.5 w-3.5 text-teal-700 shrink-0 mt-0.5" />
                              <span>
                                <strong className="text-teal-900">
                                  Behavior Pattern:
                                </strong>{' '}
                                {p.behavior_patterns}
                              </span>
                            </div>
                          )}
                          {p.care_ideologies && (
                            <div className="flex items-start gap-2 text-slate-700">
                              <HeartHandshake className="h-3.5 w-3.5 text-teal-700 shrink-0 mt-0.5" />
                              <span>
                                <strong className="text-teal-900">
                                  Care Ideology:
                                </strong>{' '}
                                {p.care_ideologies}
                              </span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 text-xs">
                      <button
                        onClick={() => setDossierPatient({ ...p })}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        360° History &amp; Behavior Dossier
                      </button>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => openQuickConsult(p.id)}
                          className="px-3 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 font-semibold text-slate-700"
                        >
                          Visit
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

                {filteredPatients.length === 0 && (
                  <div className="md:col-span-2 bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
                    No patients matched in your personal panel. Click &ldquo;Add
                    New Patient to My Panel&rdquo; to onboard a patient.
                  </div>
                )}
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
                      <th className="py-3 px-4">
                        Complaint &amp; Family-Doctor Context
                      </th>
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
                          {Number(c.is_home_doctor_general_case) === 1 && (
                            <span className="inline-block mt-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-teal-100 text-teal-800">
                              ★ Home-Doctor Auto-ID
                            </span>
                          )}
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
                        <td className="py-3.5 px-4 max-w-sm">
                          <div className="text-slate-800 font-medium">
                            {c.chief_complaint}
                          </div>
                          {c.diagnosis && (
                            <div className="text-teal-700 mt-0.5">
                              Dx: {c.diagnosis}
                            </div>
                          )}
                          {(c.auto_recognized_snapshot ||
                            c.patient_care_ideologies) && (
                            <div className="text-[11px] text-slate-500 mt-1 line-clamp-2">
                              {c.auto_recognized_snapshot ||
                                c.patient_care_ideologies}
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
                                  handleUpdateConsultationStatus(
                                    c.id,
                                    'COMPLETED'
                                  )
                                }
                                className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-semibold"
                              >
                                Complete
                              </button>
                              <button
                                onClick={() =>
                                  handleUpdateConsultationStatus(
                                    c.id,
                                    'NO_SHOW'
                                  )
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
                    My Panel E-Prescriptions &amp; Dispensing Status
                  </h2>
                  <p className="text-xs text-slate-500">
                    Synced in real time with Hospital Pharmacy &amp; Patient
                    Dosage Alerts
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
                          <strong>Diagnosis:</strong> {rx.diagnosis_summary}
                        </div>
                      </div>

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
                              {item.dosage_instruction} &bull;{' '}
                              {item.duration_days} days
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
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </main>
      </div>

      {/* MODAL: Add New Patient to My Panel (Comprehensive Medical + Behavioral + Ideology Profile) */}
      {showNewPatientModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-xl max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Add New Patient to {user.full_name}&apos;s Panel
                </h2>
                <p className="text-xs text-slate-500">
                  Record contact info, medical &amp; appointment history, and
                  Home-Doctor behavioral &amp; ideology profile
                </p>
              </div>
              <button
                onClick={() => setShowNewPatientModal(false)}
                className="p-1 rounded-lg hover:bg-slate-100"
              >
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>

            <form onSubmit={handleCreatePatient} className="space-y-4 text-xs">
              {/* 1. Demographics & Contact */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="font-bold text-slate-800">
                  1. Patient Identity &amp; Contact Channels (SMS + Email)
                </div>
                <div className="grid sm:grid-cols-3 gap-3">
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
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Phone Number * (SMS &amp; Auto-ID)
                    </label>
                    <input
                      required
                      value={patForm.phone}
                      onChange={(e) =>
                        setPatForm({ ...patForm, phone: e.target.value })
                      }
                      placeholder="+91-98450-..."
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Email Address (Email &amp; Portal Link)
                    </label>
                    <input
                      type="email"
                      value={patForm.email}
                      onChange={(e) =>
                        setPatForm({ ...patForm, email: e.target.value })
                      }
                      placeholder="patient@example.com"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                    />
                  </div>
                </div>

                <div className="grid sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Date of Birth *
                    </label>
                    <input
                      type="date"
                      required
                      value={patForm.date_of_birth}
                      onChange={(e) =>
                        setPatForm({
                          ...patForm,
                          date_of_birth: e.target.value,
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                    />
                  </div>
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
                      {['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'].map(
                        (bg) => (
                          <option key={bg}>{bg}</option>
                        )
                      )}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Emergency Family Contact
                    </label>
                    <input
                      value={patForm.emergency_contact}
                      onChange={(e) =>
                        setPatForm({
                          ...patForm,
                          emergency_contact: e.target.value,
                        })
                      }
                      placeholder="Spouse/Parent & Phone"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                    />
                  </div>
                </div>
              </div>

              {/* 2. Medical & Appointment History */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="font-bold text-slate-800">
                  2. Medical Information, Past History &amp; Prior Appointments
                </div>
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Known Drug Allergies
                    </label>
                    <input
                      value={patForm.allergies}
                      onChange={(e) =>
                        setPatForm({ ...patForm, allergies: e.target.value })
                      }
                      placeholder="e.g. Penicillin, Sulfa, NSAIDs, or None known"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Chronic Conditions
                    </label>
                    <input
                      value={patForm.chronic_conditions}
                      onChange={(e) =>
                        setPatForm({
                          ...patForm,
                          chronic_conditions: e.target.value,
                        })
                      }
                      placeholder="e.g. Hypertension, Type 2 Diabetes, Migraine"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                    />
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Past Medical / Surgical / Family History
                    </label>
                    <textarea
                      rows={2}
                      value={patForm.medical_history}
                      onChange={(e) =>
                        setPatForm({
                          ...patForm,
                          medical_history: e.target.value,
                        })
                      }
                      placeholder="Prior hospitalizations, surgeries, family history..."
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Prior Appointment History Summary
                    </label>
                    <textarea
                      rows={2}
                      value={patForm.prior_appointment_history}
                      onChange={(e) =>
                        setPatForm({
                          ...patForm,
                          prior_appointment_history: e.target.value,
                        })
                      }
                      placeholder="e.g. 2026-02 Annual checkup; 2026-07 Viral fever consult..."
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                    />
                  </div>
                </div>
              </div>

              {/* 3. Family Doctor Behavioral Patterns & Care Ideologies */}
              <div className="p-3.5 rounded-xl bg-teal-50/60 border border-teal-200 space-y-3">
                <div className="font-bold text-teal-950 flex items-center gap-1.5">
                  <Brain className="h-4 w-4 text-teal-700" />
                  3. Patient Behavioral Patterns, Health Ideologies &amp;
                  Home-Doctor Notes
                </div>
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-teal-900 mb-1">
                      Behavioral &amp; Adherence Pattern
                    </label>
                    <textarea
                      rows={2}
                      value={patForm.behavior_patterns}
                      onChange={(e) =>
                        setPatForm({
                          ...patForm,
                          behavior_patterns: e.target.value,
                        })
                      }
                      placeholder="e.g. Skips evening dose during travel; anxious about lab tests; calls early on mild fever..."
                      className="w-full px-3 py-2 rounded-xl border border-teal-300 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-teal-900 mb-1">
                      Health Ideologies &amp; Care Preferences
                    </label>
                    <textarea
                      rows={2}
                      value={patForm.care_ideologies}
                      onChange={(e) =>
                        setPatForm({
                          ...patForm,
                          care_ideologies: e.target.value,
                        })
                      }
                      placeholder="e.g. Prefers lifestyle/diet-first approach before strong antibiotics; vegetarian capsules..."
                      className="w-full px-3 py-2 rounded-xl border border-teal-300 bg-white"
                    />
                  </div>
                </div>
                <div>
                  <label className="block font-semibold text-teal-900 mb-1">
                    General-Case Family Doctor Standing Protocol
                  </label>
                  <input
                    value={patForm.general_case_notes}
                    onChange={(e) =>
                      setPatForm({
                        ...patForm,
                        general_case_notes: e.target.value,
                      })
                    }
                    placeholder="Safe general antipyretic/analgesic baseline, baseline BP, precautions for quick calls..."
                    className="w-full px-3 py-2 rounded-xl border border-teal-300 bg-white"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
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
                  Add to My Panel &amp; Enable Auto-Recognition
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: 360° Patient Longitudinal History & Behavioral Dossier */}
      {dossierPatient && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-3xl w-full p-6 shadow-xl max-h-[92vh] overflow-y-auto space-y-5">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-bold text-slate-900">
                    {dossierPatient.full_name}
                  </h2>
                  <span className="text-xs font-mono px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                    {dossierPatient.mrn}
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded-full bg-teal-100 text-teal-800">
                    <Fingerprint className="h-3.5 w-3.5" />
                    Auto-Recognition Token: {dossierPatient.recognition_code}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  {dossierPatient.gender} &bull; DOB:{' '}
                  {dossierPatient.date_of_birth} &bull; Blood:{' '}
                  <strong>{dossierPatient.blood_group}</strong> &bull; Home
                  Doctor: <strong>{user.full_name}</strong>
                </p>
              </div>
              <button
                onClick={() => setDossierPatient(null)}
                className="p-1 rounded-lg hover:bg-slate-100"
              >
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>

            <form onSubmit={handleSaveDossier} className="space-y-4 text-xs">
              <div className="grid sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Phone Number
                  </label>
                  <input
                    value={dossierPatient.phone}
                    onChange={(e) =>
                      setDossierPatient({
                        ...dossierPatient,
                        phone: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Email
                  </label>
                  <input
                    value={dossierPatient.email}
                    onChange={(e) =>
                      setDossierPatient({
                        ...dossierPatient,
                        email: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Emergency Contact
                  </label>
                  <input
                    value={dossierPatient.emergency_contact || ''}
                    onChange={(e) =>
                      setDossierPatient({
                        ...dossierPatient,
                        emergency_contact: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Allergies
                  </label>
                  <input
                    value={dossierPatient.allergies}
                    onChange={(e) =>
                      setDossierPatient({
                        ...dossierPatient,
                        allergies: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Chronic Conditions
                  </label>
                  <input
                    value={dossierPatient.chronic_conditions}
                    onChange={(e) =>
                      setDossierPatient({
                        ...dossierPatient,
                        chronic_conditions: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Medical / Surgical / Family History
                  </label>
                  <textarea
                    rows={2}
                    value={dossierPatient.medical_history || ''}
                    onChange={(e) =>
                      setDossierPatient({
                        ...dossierPatient,
                        medical_history: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Prior External Appointment History Notes
                  </label>
                  <textarea
                    rows={2}
                    value={dossierPatient.prior_appointment_history || ''}
                    onChange={(e) =>
                      setDossierPatient({
                        ...dossierPatient,
                        prior_appointment_history: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
              </div>

              <div className="p-4 rounded-xl bg-teal-50/60 border border-teal-200 space-y-3">
                <div className="font-bold text-teal-950">
                  Home-Doctor Knowledge: Behavioral Patterns &amp; Care
                  Ideologies
                </div>
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-teal-900 mb-1">
                      Patient Behavioral &amp; Adherence Pattern
                    </label>
                    <textarea
                      rows={3}
                      value={dossierPatient.behavior_patterns || ''}
                      onChange={(e) =>
                        setDossierPatient({
                          ...dossierPatient,
                          behavior_patterns: e.target.value,
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-teal-300 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-teal-900 mb-1">
                      Health Ideologies &amp; Treatment Preferences
                    </label>
                    <textarea
                      rows={3}
                      value={dossierPatient.care_ideologies || ''}
                      onChange={(e) =>
                        setDossierPatient({
                          ...dossierPatient,
                          care_ideologies: e.target.value,
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-teal-300 bg-white"
                    />
                  </div>
                </div>
                <div>
                  <label className="block font-semibold text-teal-900 mb-1">
                    General-Case Family Doctor Standing Protocol
                  </label>
                  <input
                    value={dossierPatient.general_case_notes || ''}
                    onChange={(e) =>
                      setDossierPatient({
                        ...dossierPatient,
                        general_case_notes: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-teal-300 bg-white"
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={dossierSaving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold"
                >
                  <Save className="h-3.5 w-3.5" />
                  {dossierSaving ? 'Saving...' : 'Save Dossier Updates'}
                </button>
              </div>
            </form>

            {/* Live Appointment & Prescription History Timeline */}
            <div className="pt-3 border-t border-slate-200 grid sm:grid-cols-2 gap-4 text-xs">
              <div>
                <h3 className="font-bold text-slate-900 mb-2">
                  Appointment History ({dossierConsultations.length})
                </h3>
                <div className="space-y-2 max-h-44 overflow-y-auto">
                  {dossierConsultations.map((c) => (
                    <div
                      key={c.id}
                      className="p-2.5 rounded-xl bg-slate-50 border border-slate-200"
                    >
                      <div className="flex justify-between font-semibold text-slate-800">
                        <span>
                          {new Date(c.scheduled_at).toLocaleDateString()}
                        </span>
                        <span>{c.status}</span>
                      </div>
                      <div className="text-slate-600 mt-0.5">
                        {c.chief_complaint}
                      </div>
                    </div>
                  ))}
                  {dossierConsultations.length === 0 && (
                    <div className="text-slate-400">
                      No recorded platform consultations yet.
                    </div>
                  )}
                </div>
              </div>

              <div>
                <h3 className="font-bold text-slate-900 mb-2">
                  Prescription History ({dossierPrescriptions.length})
                </h3>
                <div className="space-y-2 max-h-44 overflow-y-auto">
                  {dossierPrescriptions.map((r) => (
                    <div
                      key={r.id}
                      className="p-2.5 rounded-xl bg-slate-50 border border-slate-200"
                    >
                      <div className="flex justify-between font-semibold text-slate-800">
                        <span>{r.rx_number}</span>
                        <span>{r.status}</span>
                      </div>
                      <div className="text-slate-600 mt-0.5">
                        {r.diagnosis_summary}
                      </div>
                    </div>
                  ))}
                  {dossierPrescriptions.length === 0 && (
                    <div className="text-slate-400">No prescriptions yet.</div>
                  )}
                </div>
              </div>
            </div>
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
            <form
              onSubmit={handleCreateConsultation}
              className="space-y-3.5 text-xs"
            >
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  My Panel Patient *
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
                      setConsultForm({
                        ...consultForm,
                        visit_type: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                  >
                    <option>Outpatient Consultation</option>
                    <option>Home-Doctor General Case</option>
                    <option>Follow-up Visit</option>
                    <option>Chronic Care Review</option>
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
                      setConsultForm({
                        ...consultForm,
                        diagnosis: e.target.value,
                      })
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
                      setConsultForm({
                        ...consultForm,
                        vitals_bp: e.target.value,
                      })
                    }
                    placeholder="120/80 mmHg"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Clinical Plan &amp; Notes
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

      {/* MODAL: Write E-Prescription */}
      {showNewRxModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-xl max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Write Hospital E-Prescription
                </h2>
                <p className="text-xs text-slate-500">
                  Live formulary stock + patient allergy &amp; ideology check
                </p>
              </div>
              <button
                onClick={() => setShowNewRxModal(false)}
                className="p-1 rounded-lg hover:bg-slate-100"
              >
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>

            <form
              onSubmit={handleCreatePrescription}
              className="space-y-4 text-xs"
            >
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    My Panel Patient *
                  </label>
                  <select
                    required
                    value={rxForm.patient_id}
                    onChange={(e) =>
                      setRxForm({
                        ...rxForm,
                        patient_id: Number(e.target.value),
                      })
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
                      setRxForm({
                        ...rxForm,
                        diagnosis_summary: e.target.value,
                      })
                    }
                    placeholder="Indication / Diagnosis"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
              </div>

              {selectedRxPatient && (
                <div className="space-y-2">
                  {selectedRxPatient.allergies.toLowerCase() !==
                    'none known' && (
                    <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex items-center gap-2">
                      <AlertTriangle className="h-4 w-4 shrink-0" />
                      <span>
                        <strong>Patient Allergy Alert:</strong>{' '}
                        {selectedRxPatient.allergies}
                      </span>
                    </div>
                  )}
                  {(selectedRxPatient.care_ideologies ||
                    selectedRxPatient.behavior_patterns) && (
                    <div className="p-3 rounded-xl bg-teal-50/70 border border-teal-200 text-teal-900">
                      <strong>Patient Ideology / Adherence Recall:</strong>{' '}
                      {selectedRxPatient.care_ideologies}{' '}
                      {selectedRxPatient.behavior_patterns
                        ? `• ${selectedRxPatient.behavior_patterns}`
                        : ''}
                    </div>
                  )}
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
                          Advisory: Stock ({med.available_stock}) is below
                          prescribed qty ({item.quantity_prescribed}). Patient
                          will be auto-subscribed for instant SMS/Email restock
                          notification.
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
                              updated[idx].duration_days = Number(
                                e.target.value
                              );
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
                  onChange={(e) =>
                    setRxForm({ ...rxForm, notes: e.target.value })
                  }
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
