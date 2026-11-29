'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  BellRing,
  Boxes,
  CalendarCheck2,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  History,
  Layers,
  LogOut,
  Mail,
  PackageCheck,
  PackagePlus,
  Pill,
  Plus,
  RefreshCw,
  Search,
  Smartphone,
  Snowflake,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import type {
  AuthUser,
  Consultation,
  Medicine,
  MedicineBatch,
  PatientNotification,
  Prescription,
  PurchaseOrder,
  StockMovement,
  Supplier,
} from '@/lib/types';

type AdminTab =
  | 'overview'
  | 'appointments'
  | 'inventory'
  | 'batches'
  | 'dispensing'
  | 'supply_chain';

interface DraftPOItem {
  medicine_id: number;
  quantity_ordered: number;
  unit_cost: number;
}

function daysUntil(dateStr: string | null): number | null {
  if (!dateStr) return null;
  const target = new Date(dateStr + 'T00:00:00');
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return Math.ceil((target.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
}

export default function PharmacyAdminPortalClient({
  user,
}: {
  user: AuthUser;
}) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [batches, setBatches] = useState<MedicineBatch[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [prescriptions, setPrescriptions] = useState<Prescription[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);
  const [appointments, setAppointments] = useState<Consultation[]>([]);
  const [notificationsLog, setNotificationsLog] = useState<
    PatientNotification[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Filters
  const [medSearch, setMedSearch] = useState('');
  const [stockFilter, setStockFilter] = useState<string>('ALL');
  const [rxFilter, setRxFilter] = useState<string>('PENDING');
  const [apptFilter, setApptFilter] = useState<string>(
    'PENDING_ADMIN_APPROVAL'
  );
  const [pharmacistNotesMap, setPharmacistNotesMap] = useState<
    Record<number, string>
  >({});
  const [adminNotesMap, setAdminNotesMap] = useState<Record<number, string>>(
    {}
  );

  // Modals
  const [showAddSkuModal, setShowAddSkuModal] = useState(false);
  const [showAddBatchModal, setShowAddBatchModal] = useState(false);
  const [showCreatePOModal, setShowCreatePOModal] = useState(false);
  const [showAddSupplierModal, setShowAddSupplierModal] = useState(false);

  // Add SKU Form
  const [skuForm, setSkuForm] = useState({
    sku: '',
    name: '',
    generic_name: '',
    category: 'Antibiotics',
    dosage_form: 'Tablet',
    strength: '',
    unit: 'Tablets',
    reorder_level: 100,
    unit_price: 15,
    storage_location: 'Rack A-3',
    requires_cold_chain: false,
    preferred_supplier_id: 0,
    initial_quantity: 200,
    initial_batch_number: '',
    initial_expiry_date: (() => {
      const d = new Date();
      d.setFullYear(d.getFullYear() + 1);
      return d.toISOString().split('T')[0];
    })(),
  });

  // Add Batch Form
  const [batchForm, setBatchForm] = useState({
    medicine_id: 0,
    batch_number: '',
    expiry_date: (() => {
      const d = new Date();
      d.setFullYear(d.getFullYear() + 1);
      return d.toISOString().split('T')[0];
    })(),
    quantity: 150,
    unit_cost: 12,
    supplier_id: 0,
    reference_note: 'Direct pharmacy goods receipt',
  });

  // Create Purchase Order Form
  const [poForm, setPoForm] = useState<{
    supplier_id: number;
    priority: 'STANDARD' | 'URGENT' | 'CRITICAL_STOCKOUT';
    notes: string;
    items: DraftPOItem[];
  }>({
    supplier_id: 0,
    priority: 'STANDARD',
    notes: '',
    items: [{ medicine_id: 0, quantity_ordered: 200, unit_cost: 15 }],
  });

  // Add Supplier Form
  const [supForm, setSupForm] = useState({
    name: '',
    contact_person: '',
    email: '',
    phone: '',
    lead_time_days: 3,
    category_focus: 'General Hospital Formulary',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [medRes, rxRes, scRes, apptRes] = await Promise.all([
        fetch('/api/medicines?include_details=1'),
        fetch('/api/prescriptions'),
        fetch('/api/supply-chain'),
        fetch('/api/admin/appointments'),
      ]);

      const [medData, rxData, scData, apptData] = await Promise.all([
        medRes.json(),
        rxRes.json(),
        scRes.json(),
        apptRes.json(),
      ]);

      if (medData.medicines) setMedicines(medData.medicines);
      if (medData.batches) setBatches(medData.batches);
      if (medData.movements) setMovements(medData.movements);
      if (rxData.prescriptions) setPrescriptions(rxData.prescriptions);
      if (scData.suppliers) setSuppliers(scData.suppliers);
      if (scData.purchaseOrders) setPurchaseOrders(scData.purchaseOrders);
      if (apptData.appointments) setAppointments(apptData.appointments);
      if (apptData.notificationsLog)
        setNotificationsLog(apptData.notificationsLog);
    } catch {
      setBanner({
        type: 'error',
        message:
          'Failed to synchronize pharmacy inventory, supply chain & appointment data.',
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
    router.push('/login?role=PHARMACY_ADMIN');
    router.refresh();
  }

  function openQuickRestockPO(med: Medicine) {
    const supplierId = med.preferred_supplier_id || suppliers[0]?.id || 0;
    const suggestedQty = Math.max(
      med.reorder_level * 2 - med.available_stock,
      100
    );
    setPoForm({
      supplier_id: supplierId,
      priority:
        med.stock_status === 'OUT_OF_STOCK' ? 'CRITICAL_STOCKOUT' : 'URGENT',
      notes: `Automated reorder triggered for ${med.sku} (${med.name})`,
      items: [
        {
          medicine_id: med.id,
          quantity_ordered: suggestedQty,
          unit_cost: Number((med.unit_price * 0.75).toFixed(2)) || 10,
        },
      ],
    });
    setShowCreatePOModal(true);
  }

  function openReceiveBatchForMedicine(med: Medicine) {
    setBatchForm((prev) => ({
      ...prev,
      medicine_id: med.id,
      supplier_id: med.preferred_supplier_id || suppliers[0]?.id || 0,
      unit_cost: Number((med.unit_price * 0.75).toFixed(2)) || 10,
      batch_number: `${med.sku.split('-')[1] || 'LOT'}-${Math.floor(
        100 + Math.random() * 900
      )}`,
    }));
    setShowAddBatchModal(true);
  }

  async function handleCreateSku(e: React.FormEvent) {
    e.preventDefault();
    setBanner(null);
    const res = await fetch('/api/medicines', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...skuForm,
        preferred_supplier_id:
          skuForm.preferred_supplier_id || suppliers[0]?.id,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setBanner({
        type: 'error',
        message: data.error || 'Could not add medicine SKU.',
      });
      return;
    }
    setShowAddSkuModal(false);
    setBanner({
      type: 'success',
      message: `Added ${skuForm.name} (${skuForm.sku.toUpperCase()}) to hospital formulary.`,
    });
    loadData();
  }

  async function handleAddBatch(e: React.FormEvent) {
    e.preventDefault();
    setBanner(null);
    const res = await fetch('/api/medicines/batches', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'ADD_BATCH',
        ...batchForm,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setBanner({
        type: 'error',
        message: data.error || 'Failed to add batch.',
      });
      return;
    }
    setShowAddBatchModal(false);
    const restockAlertText =
      data.notifiedPatientsCount > 0
        ? ` Automatically notified ${data.notifiedPatientsCount} waiting patient(s) via Phone SMS & Email that their medicine has arrived!`
        : '';
    setBanner({
      type: 'success',
      message: `Batch ${batchForm.batch_number.toUpperCase()} added to live stock.${restockAlertText}`,
    });
    loadData();
  }

  async function handleAdjustBatch(
    batchId: number,
    delta: number,
    movementType: 'ADJUSTMENT' | 'EXPIRED_WRITE_OFF' = 'ADJUSTMENT'
  ) {
    setBanner(null);
    const res = await fetch('/api/medicines/batches', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'ADJUST_BATCH',
        batch_id: batchId,
        delta,
        movement_type: movementType,
        reference_note:
          movementType === 'EXPIRED_WRITE_OFF'
            ? 'Pharmacist expiry/damage write-off'
            : `Cycle count stock adjustment (${delta > 0 ? '+' : ''}${delta})`,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      const restockText =
        data.notifiedPatientsCount > 0
          ? ` (${data.notifiedPatientsCount} waiting patient(s) notified via SMS & Email!)`
          : '';
      setBanner({
        type: 'success',
        message: `Batch stock quantity updated and logged in audit trail.${restockText}`,
      });
      loadData();
    }
  }

  async function handleDispensePrescription(rxId: number) {
    setBanner(null);
    const res = await fetch('/api/prescriptions', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: rxId,
        action: 'DISPENSE',
        pharmacist_notes: pharmacistNotesMap[rxId] || '',
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setBanner({ type: 'error', message: data.error || 'Dispensing failed.' });
      return;
    }
    setBanner({
      type: 'success',
      message: `Prescription ${
        data.status === 'DISPENSED' ? 'fully dispensed' : 'partially dispensed'
      } (${data.unitsDispensed} units deducted via FEFO; dosage SMS & Email sent to patient).`,
    });
    loadData();
  }

  async function handleCreatePO(e: React.FormEvent) {
    e.preventDefault();
    setBanner(null);
    const validItems = poForm.items.filter((i) => i.medicine_id > 0);
    if (!poForm.supplier_id || validItems.length === 0) {
      setBanner({
        type: 'error',
        message: 'Select a supplier and at least one medicine to order.',
      });
      return;
    }

    const res = await fetch('/api/supply-chain', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'PURCHASE_ORDER',
        supplier_id: poForm.supplier_id,
        priority: poForm.priority,
        notes: poForm.notes,
        items: validItems,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setBanner({
        type: 'error',
        message: data.error || 'Failed to issue PO.',
      });
      return;
    }
    setShowCreatePOModal(false);
    setBanner({
      type: 'success',
      message: `Purchase Order ${data.po_number} issued to supplier.`,
    });
    loadData();
  }

  async function handleUpdatePOStatus(
    poId: number,
    status: 'IN_TRANSIT' | 'RECEIVED' | 'CANCELLED'
  ) {
    setBanner(null);
    const res = await fetch('/api/supply-chain', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: poId, status }),
    });
    const data = await res.json();
    if (!res.ok) {
      setBanner({
        type: 'error',
        message: data.error || 'Failed to update PO status.',
      });
      return;
    }
    const notifiedText =
      status === 'RECEIVED' && data.notifiedPatientsCount > 0
        ? ` Automatically notified ${data.notifiedPatientsCount} waiting patient(s) via Phone SMS & Email that their out-of-stock medicine has arrived!`
        : '';
    setBanner({
      type: 'success',
      message:
        status === 'RECEIVED'
          ? `Shipment received! New medicine batches ingested into live stock.${notifiedText}`
          : `Purchase Order status updated to ${status.replace('_', ' ')}.`,
    });
    loadData();
  }

  async function handleCreateSupplier(e: React.FormEvent) {
    e.preventDefault();
    setBanner(null);
    const res = await fetch('/api/supply-chain', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'SUPPLIER',
        ...supForm,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setBanner({
        type: 'error',
        message: data.error || 'Could not register supplier.',
      });
      return;
    }
    setShowAddSupplierModal(false);
    setSupForm({
      name: '',
      contact_person: '',
      email: '',
      phone: '',
      lead_time_days: 3,
      category_focus: 'General Hospital Formulary',
    });
    setBanner({
      type: 'success',
      message: 'New pharmaceutical supplier onboarded.',
    });
    loadData();
  }

  async function handleAppointmentDecision(
    apptId: number,
    decision: 'CONFIRM' | 'REJECT'
  ) {
    setBanner(null);
    const res = await fetch('/api/admin/appointments', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: apptId,
        decision,
        admin_notes: adminNotesMap[apptId] || '',
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setBanner({
        type: 'error',
        message: data.error || 'Failed to update appointment confirmation.',
      });
      return;
    }
    setBanner({
      type: 'success',
      message:
        decision === 'CONFIRM'
          ? 'Appointment CONFIRMED! Added to Doctor schedule and confirmation dispatched to Patient via Phone SMS & Email.'
          : 'Appointment request declined; update dispatched to Patient via Phone SMS & Email.',
    });
    loadData();
  }

  // Computed metrics
  const outOfStockMeds = medicines.filter(
    (m) => m.stock_status === 'OUT_OF_STOCK'
  );
  const lowStockMeds = medicines.filter((m) => m.stock_status === 'LOW_STOCK');
  const expiringSoonBatches = batches.filter((b) => {
    if (b.quantity_remaining <= 0) return false;
    const d = daysUntil(b.expiry_date);
    return d !== null && d >= 0 && d <= 90;
  });
  const totalValuation = medicines.reduce(
    (sum, m) => sum + m.available_stock * m.unit_price,
    0
  );
  const pendingRxCount = prescriptions.filter(
    (r) => r.status === 'PENDING' || r.status === 'PARTIALLY_DISPENSED'
  ).length;
  const openPOCount = purchaseOrders.filter(
    (po) => po.status === 'ORDERED' || po.status === 'IN_TRANSIT'
  ).length;
  const pendingApptApprovals = appointments.filter(
    (a) => a.status === 'PENDING_ADMIN_APPROVAL'
  );

  const filteredMedicines = medicines.filter((m) => {
    if (stockFilter === 'OUT_OF_STOCK' && m.stock_status !== 'OUT_OF_STOCK')
      return false;
    if (stockFilter === 'LOW_STOCK' && m.stock_status !== 'LOW_STOCK')
      return false;
    if (stockFilter === 'IN_STOCK' && m.stock_status !== 'IN_STOCK')
      return false;
    if (stockFilter === 'COLD_CHAIN' && m.requires_cold_chain !== 1)
      return false;

    if (!medSearch.trim()) return true;
    const q = medSearch.toLowerCase();
    return (
      m.name.toLowerCase().includes(q) ||
      m.generic_name.toLowerCase().includes(q) ||
      m.sku.toLowerCase().includes(q) ||
      m.category.toLowerCase().includes(q) ||
      m.storage_location.toLowerCase().includes(q)
    );
  });

  const filteredRx = prescriptions.filter((r) => {
    if (rxFilter === 'ALL') return true;
    if (rxFilter === 'PENDING') {
      return r.status === 'PENDING' || r.status === 'PARTIALLY_DISPENSED';
    }
    return r.status === rxFilter;
  });

  const filteredAppointments = appointments.filter((a) =>
    apptFilter === 'ALL' ? true : a.status === apptFilter
  );

  return (
    <div className="min-h-screen flex bg-slate-50">
      {/* Sidebar */}
      <aside className="w-68 bg-slate-950 text-slate-200 flex flex-col shrink-0 border-r border-slate-800">
        <div className="p-5 border-b border-slate-800 flex items-center gap-3">
          <div className="h-9 w-9 rounded-xl bg-indigo-500 text-white flex items-center justify-center">
            <Boxes className="h-5 w-5" />
          </div>
          <div>
            <div className="font-bold text-white leading-tight">
              Health-Circle
            </div>
            <div className="text-[11px] text-indigo-400 font-medium">
              Pharmacy &amp; Operations Admin
            </div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          <button
            onClick={() => setActiveTab('overview')}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition ${
              activeTab === 'overview'
                ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'
                : 'text-slate-300 hover:bg-slate-900 hover:text-white'
            }`}
          >
            <span className="flex items-center gap-3">
              <Layers className="h-4 w-4" />
              Command Overview
            </span>
            {outOfStockMeds.length + lowStockMeds.length > 0 && (
              <span className="text-xs px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300">
                {outOfStockMeds.length + lowStockMeds.length}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('appointments')}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition ${
              activeTab === 'appointments'
                ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'
                : 'text-slate-300 hover:bg-slate-900 hover:text-white'
            }`}
          >
            <span className="flex items-center gap-3">
              <CalendarCheck2 className="h-4 w-4" />
              Appt Confirmations
            </span>
            {pendingApptApprovals.length > 0 && (
              <span className="text-xs px-2 py-0.5 rounded-full bg-amber-500/25 text-amber-300">
                {pendingApptApprovals.length}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('inventory')}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition ${
              activeTab === 'inventory'
                ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'
                : 'text-slate-300 hover:bg-slate-900 hover:text-white'
            }`}
          >
            <span className="flex items-center gap-3">
              <Pill className="h-4 w-4" />
              Medicine Stock Ledger
            </span>
            <span className="text-xs px-2 py-0.5 rounded-full bg-slate-800 text-slate-300">
              {medicines.length}
            </span>
          </button>

          <button
            onClick={() => setActiveTab('batches')}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition ${
              activeTab === 'batches'
                ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'
                : 'text-slate-300 hover:bg-slate-900 hover:text-white'
            }`}
          >
            <span className="flex items-center gap-3">
              <History className="h-4 w-4" />
              Batches, Expiry &amp; Audit
            </span>
            {expiringSoonBatches.length > 0 && (
              <span className="text-xs px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300">
                {expiringSoonBatches.length}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('dispensing')}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition ${
              activeTab === 'dispensing'
                ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'
                : 'text-slate-300 hover:bg-slate-900 hover:text-white'
            }`}
          >
            <span className="flex items-center gap-3">
              <ClipboardCheck className="h-4 w-4" />
              Rx Dispensing Queue
            </span>
            {pendingRxCount > 0 && (
              <span className="text-xs px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300">
                {pendingRxCount}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('supply_chain')}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition ${
              activeTab === 'supply_chain'
                ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'
                : 'text-slate-300 hover:bg-slate-900 hover:text-white'
            }`}
          >
            <span className="flex items-center gap-3">
              <Truck className="h-4 w-4" />
              Supply Chain &amp; POs
            </span>
            {openPOCount > 0 && (
              <span className="text-xs px-2 py-0.5 rounded-full bg-indigo-500/25 text-indigo-300">
                {openPOCount}
              </span>
            )}
          </button>
        </nav>

        <div className="p-4 border-t border-slate-800 space-y-3">
          <div className="rounded-xl bg-slate-900 p-3 border border-slate-800">
            <div className="text-xs font-semibold text-white truncate">
              {user.full_name}
            </div>
            <div className="text-[11px] text-indigo-400 truncate">
              {user.sub_role}
            </div>
            <div className="text-[11px] text-slate-400 truncate mt-0.5">
              {user.department}
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-slate-900 hover:bg-rose-600/20 hover:text-rose-300 text-xs font-semibold text-slate-300 transition border border-slate-800"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="h-16 bg-white border-b border-slate-200 px-6 flex items-center justify-between sticky top-0 z-20">
          <div>
            <h1 className="text-lg font-bold text-slate-900">
              {activeTab === 'overview' &&
                'Pharmacy Stock, Supply Chain & Operations Command'}
              {activeTab === 'appointments' &&
                'Patient Appointment Confirmation & SMS/Email Dispatch'}
              {activeTab === 'inventory' && 'Hospital Medicine Stock Ledger'}
              {activeTab === 'batches' &&
                'FEFO Batch Expiry Control & Stock Audit Log'}
              {activeTab === 'dispensing' &&
                'Doctor E-Prescription Dispensing Queue'}
              {activeTab === 'supply_chain' &&
                'Pharmaceutical Supply Chain & Restock Orders'}
            </h1>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={loadData}
              className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 transition"
              title="Refresh stock & supply chain state"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              onClick={() => {
                setSkuForm((p) => ({
                  ...p,
                  preferred_supplier_id: suppliers[0]?.id || 0,
                }));
                setShowAddSkuModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition"
            >
              <PackagePlus className="h-4 w-4 text-indigo-600" />
              New Medicine SKU
            </button>
            <button
              onClick={() => {
                setBatchForm((p) => ({
                  ...p,
                  medicine_id: medicines[0]?.id || 0,
                  supplier_id: suppliers[0]?.id || 0,
                }));
                setShowAddBatchModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition"
            >
              <Plus className="h-4 w-4 text-indigo-600" />
              Receive Batch
            </button>
            <button
              onClick={() => {
                setPoForm({
                  supplier_id: suppliers[0]?.id || 0,
                  priority: 'STANDARD',
                  notes: '',
                  items: [
                    {
                      medicine_id: medicines[0]?.id || 0,
                      quantity_ordered: 200,
                      unit_cost: 15,
                    },
                  ],
                });
                setShowCreatePOModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-xs font-semibold text-white transition shadow-sm"
            >
              <Truck className="h-4 w-4" />
              Create Restock PO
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
              {/* Pending Patient Appointment Confirmations Banner */}
              {pendingApptApprovals.length > 0 && (
                <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <CalendarCheck2 className="h-5 w-5 text-amber-700 shrink-0" />
                    <div className="text-xs text-amber-900">
                      <span className="font-bold text-sm">
                        {pendingApptApprovals.length} Patient Appointment Request(s)
                        Awaiting Administrator Confirmation
                      </span>
                      <p className="mt-0.5">
                        Patients cannot self-confirm doctor visits. Review and
                        confirm slots to notify patients via Phone SMS &amp; Email.
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => setActiveTab('appointments')}
                    className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold shrink-0"
                  >
                    Review &amp; Confirm ({pendingApptApprovals.length})
                  </button>
                </div>
              )}

              {/* KPI Strip */}
              <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-4">
                <div className="bg-white rounded-2xl border border-slate-200 p-4">
                  <div className="text-[11px] font-semibold text-slate-500 uppercase">
                    Formulary SKUs
                  </div>
                  <div className="text-2xl font-bold text-slate-900 mt-1.5">
                    {medicines.length}
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    ₹
                    {totalValuation.toLocaleString('en-IN', {
                      maximumFractionDigits: 0,
                    })}{' '}
                    stock value
                  </div>
                </div>

                <div className="bg-rose-50/60 rounded-2xl border border-rose-200 p-4">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-rose-700 uppercase">
                    <span>Out of Stock</span>
                    <AlertOctagon className="h-4 w-4 text-rose-600" />
                  </div>
                  <div className="text-2xl font-bold text-rose-700 mt-1.5">
                    {outOfStockMeds.length}
                  </div>
                  <div className="text-xs text-rose-600/90 mt-1">
                    Patients auto-notified on restock
                  </div>
                </div>

                <div className="bg-amber-50/60 rounded-2xl border border-amber-200 p-4">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-amber-800 uppercase">
                    <span>Low Stock (&le; Reorder)</span>
                    <AlertTriangle className="h-4 w-4 text-amber-600" />
                  </div>
                  <div className="text-2xl font-bold text-amber-800 mt-1.5">
                    {lowStockMeds.length}
                  </div>
                  <div className="text-xs text-amber-700 mt-1">
                    Below safety buffer threshold
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 p-4">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 uppercase">
                    <span>Expiring &le; 90 Days</span>
                    <Clock className="h-4 w-4 text-amber-600" />
                  </div>
                  <div className="text-2xl font-bold text-slate-900 mt-1.5">
                    {expiringSoonBatches.length}
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    Prioritized automatically by FEFO
                  </div>
                </div>

                <div className="bg-indigo-50/60 rounded-2xl border border-indigo-200 p-4">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-indigo-800 uppercase">
                    <span>Active Pipeline</span>
                    <Truck className="h-4 w-4 text-indigo-600" />
                  </div>
                  <div className="text-2xl font-bold text-indigo-900 mt-1.5">
                    {openPOCount} POs &bull; {pendingRxCount} Rx
                  </div>
                  <div className="text-xs text-indigo-700 mt-1">
                    Supply orders &amp; dispensing queue
                  </div>
                </div>
              </div>

              <div className="grid lg:grid-cols-3 gap-6">
                {/* Critical Stockout & Low-Stock Action Center */}
                <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                    <div>
                      <h2 className="text-sm font-bold text-slate-900">
                        Stockout &amp; Low-Stock Replenishment Alerts
                      </h2>
                      <p className="text-xs text-slate-500">
                        Receiving stock automatically dispatches SMS &amp; Email
                        restock alerts to waiting patients
                      </p>
                    </div>
                    <button
                      onClick={() => setActiveTab('inventory')}
                      className="text-xs font-semibold text-indigo-600 hover:underline"
                    >
                      Full Ledger
                    </button>
                  </div>

                  <div className="divide-y divide-slate-100">
                    {[...outOfStockMeds, ...lowStockMeds].map((m) => (
                      <div
                        key={m.id}
                        className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span
                              className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                                m.stock_status === 'OUT_OF_STOCK'
                                  ? 'bg-rose-100 text-rose-800'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {m.stock_status.replace('_', ' ')}
                            </span>
                            <span className="font-bold text-sm text-slate-900">
                              {m.name} ({m.strength})
                            </span>
                            <span className="text-xs font-mono text-slate-500">
                              {m.sku}
                            </span>
                            {m.requires_cold_chain === 1 && (
                              <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded bg-sky-100 text-sky-800 font-medium">
                                <Snowflake className="h-3 w-3" /> 2-8°C
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-500 mt-1">
                            Available: <strong>{m.available_stock}</strong>{' '}
                            {m.unit} &bull; Reorder Level:{' '}
                            <strong>{m.reorder_level}</strong> &bull; Preferred
                            Vendor: {m.preferred_supplier_name || 'Any'}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            onClick={() => openReceiveBatchForMedicine(m)}
                            className="px-3 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-700"
                          >
                            + Batch
                          </button>
                          <button
                            onClick={() => openQuickRestockPO(m)}
                            className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-xs font-semibold text-white"
                          >
                            Order Restock PO
                          </button>
                        </div>
                      </div>
                    ))}
                    {outOfStockMeds.length + lowStockMeds.length === 0 && (
                      <div className="p-8 text-center text-sm text-slate-500">
                        All hospital formulary medicines are above reorder
                        thresholds!
                      </div>
                    )}
                  </div>
                </div>

                {/* Expiring Soon FEFO Radar + Active Inbound Shipments */}
                <div className="space-y-6">
                  <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                    <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                      <h2 className="text-sm font-bold text-slate-900">
                        Inbound Supply Shipments
                      </h2>
                      <button
                        onClick={() => setActiveTab('supply_chain')}
                        className="text-xs font-semibold text-indigo-600 hover:underline"
                      >
                        Manage
                      </button>
                    </div>
                    <div className="divide-y divide-slate-100">
                      {purchaseOrders
                        .filter((po) => po.status !== 'RECEIVED')
                        .slice(0, 3)
                        .map((po) => (
                          <div key={po.id} className="p-4 text-xs space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="font-mono font-bold text-indigo-700">
                                {po.po_number}
                              </span>
                              <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 font-semibold">
                                {po.status.replace('_', ' ')}
                              </span>
                            </div>
                            <div className="text-slate-700 font-medium">
                              {po.supplier_name}
                            </div>
                            <div className="flex items-center justify-between pt-1">
                              <span className="text-slate-500">
                                ETA: {po.expected_delivery}
                              </span>
                              <button
                                onClick={() =>
                                  handleUpdatePOStatus(po.id, 'RECEIVED')
                                }
                                className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
                              >
                                Receive Stock
                              </button>
                            </div>
                          </div>
                        ))}
                    </div>
                  </div>

                  <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                    <div className="px-5 py-4 border-b border-slate-200">
                      <h2 className="text-sm font-bold text-slate-900">
                        FEFO Expiry Watch (&le; 90 Days)
                      </h2>
                      <p className="text-xs text-slate-500">
                        Batches prioritized first during dispensing
                      </p>
                    </div>
                    <div className="divide-y divide-slate-100">
                      {expiringSoonBatches.map((b) => {
                        const days = daysUntil(b.expiry_date);
                        return (
                          <div key={b.id} className="p-4 text-xs">
                            <div className="flex items-center justify-between font-semibold text-slate-900">
                              <span>{b.medicine_name}</span>
                              <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                                {days} days left
                              </span>
                            </div>
                            <div className="text-slate-500 mt-1 flex items-center justify-between">
                              <span>Batch: {b.batch_number}</span>
                              <span>
                                Rem: <strong>{b.quantity_remaining}</strong>{' '}
                                (Exp: {b.expiry_date})
                              </span>
                            </div>
                          </div>
                        );
                      })}
                      {expiringSoonBatches.length === 0 && (
                        <div className="p-5 text-xs text-slate-500 text-center">
                          No active batches expiring within 90 days.
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* PATIENT APPOINTMENT CONFIRMATIONS + NOTIFICATION DISPATCH LOG TAB */}
          {activeTab === 'appointments' && (
            <div className="grid lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200">
                  <div className="flex items-center gap-2">
                    {[
                      {
                        id: 'PENDING_ADMIN_APPROVAL',
                        label: `Pending Approval (${pendingApptApprovals.length})`,
                      },
                      { id: 'SCHEDULED', label: 'Confirmed' },
                      { id: 'ALL', label: 'All Appointments' },
                    ].map((f) => (
                      <button
                        key={f.id}
                        onClick={() => setApptFilter(f.id)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                          apptFilter === f.id
                            ? 'bg-indigo-600 text-white'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-4">
                  {filteredAppointments.map((a) => {
                    const isPending = a.status === 'PENDING_ADMIN_APPROVAL';
                    return (
                      <div
                        key={a.id}
                        className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-100">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-sm text-slate-900">
                                {a.patient_name}
                              </span>
                              <span className="text-xs font-mono text-slate-500">
                                ({a.patient_mrn})
                              </span>
                              {a.booked_by_role === 'PATIENT' && (
                                <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-sky-100 text-sky-800">
                                  Requested by Patient
                                </span>
                              )}
                              {Number(a.is_home_doctor_general_case) === 1 && (
                                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-teal-100 text-teal-800 border border-teal-200">
                                  ★ Priority Home-Doctor Patient
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-slate-500 mt-1">
                              Phone: <strong>{a.patient_phone || 'N/A'}</strong>{' '}
                              &bull; Email:{' '}
                              <strong>{a.patient_email || 'N/A'}</strong>
                            </div>
                          </div>

                          <span
                            className={`text-xs font-semibold px-3 py-1 rounded-full ${
                              isPending
                                ? 'bg-amber-100 text-amber-800'
                                : a.status === 'SCHEDULED'
                                ? 'bg-emerald-100 text-emerald-800'
                                : a.status === 'REJECTED'
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {isPending
                              ? 'PENDING ADMIN CONFIRMATION'
                              : a.status}
                          </span>
                        </div>

                        <div className="text-xs space-y-1 text-slate-700">
                          <div>
                            <strong>Respective Doctor:</strong> {a.doctor_name}{' '}
                            ({a.doctor_department}) &bull;{' '}
                            <strong>Visit Type:</strong> {a.visit_type}
                          </div>
                          <div>
                            <strong>Requested Date &amp; Time:</strong>{' '}
                            {new Date(a.scheduled_at).toLocaleString([], {
                              dateStyle: 'medium',
                              timeStyle: 'short',
                            })}
                          </div>
                          <div>
                            <strong>Reason / Symptoms:</strong>{' '}
                            {a.chief_complaint}
                          </div>
                          {a.auto_recognized_snapshot && (
                            <div className="mt-1.5 p-2.5 rounded-xl bg-teal-50/70 border border-teal-200 text-[11px] text-teal-900">
                              <strong>Home-Doctor Auto-Recognition Context:</strong>{' '}
                              {a.auto_recognized_snapshot}
                            </div>
                          )}
                        </div>

                        {isPending ? (
                          <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                            <input
                              type="text"
                              value={adminNotesMap[a.id] || ''}
                              onChange={(e) =>
                                setAdminNotesMap({
                                  ...adminNotesMap,
                                  [a.id]: e.target.value,
                                })
                              }
                              placeholder="Optional Admin confirmation note (e.g. OPD Room 204, arrive 15m early)..."
                              className="flex-1 px-3 py-2 text-xs rounded-xl border border-slate-300"
                            />
                            <button
                              onClick={() =>
                                handleAppointmentDecision(a.id, 'CONFIRM')
                              }
                              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shrink-0"
                            >
                              Confirm &amp; Send SMS/Email
                            </button>
                            <button
                              onClick={() =>
                                handleAppointmentDecision(a.id, 'REJECT')
                              }
                              className="px-3 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold shrink-0"
                            >
                              Decline
                            </button>
                          </div>
                        ) : (
                          a.admin_notes && (
                            <div className="text-xs text-slate-600 bg-slate-50 rounded-xl px-3.5 py-2">
                              <strong>Admin Note:</strong> {a.admin_notes}
                            </div>
                          )
                        )}
                      </div>
                    );
                  })}

                  {filteredAppointments.length === 0 && (
                    <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
                      No appointments matching this filter.
                    </div>
                  )}
                </div>
              </div>

              {/* Outbound SMS & Email Notification Dispatch Audit Log */}
              <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden h-fit">
                <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
                  <BellRing className="h-4 w-4 text-indigo-600" />
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">
                      Patient SMS &amp; Email Dispatch Log
                    </h2>
                    <p className="text-xs text-slate-500">
                      Dosage, restock &amp; booking confirmation alerts
                    </p>
                  </div>
                </div>
                <div className="divide-y divide-slate-100 max-h-[620px] overflow-y-auto">
                  {notificationsLog.map((n) => (
                    <div key={n.id} className="p-3.5 text-xs space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-900">
                          {n.patient_name} ({n.patient_mrn})
                        </span>
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                            n.category === 'STOCK_ARRIVED'
                              ? 'bg-emerald-100 text-emerald-800'
                              : n.category === 'DOSAGE_REMINDER'
                              ? 'bg-sky-100 text-sky-800'
                              : 'bg-indigo-100 text-indigo-800'
                          }`}
                        >
                          {n.category.replace('_', ' ')}
                        </span>
                      </div>
                      <div className="font-medium text-slate-800">
                        {n.title}
                      </div>
                      <div className="text-[11px] text-slate-500 flex flex-col gap-0.5">
                        <span className="inline-flex items-center gap-1">
                          <Smartphone className="h-3 w-3 text-emerald-600" />
                          {n.phone_recipient} ({n.sms_status})
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Mail className="h-3 w-3 text-sky-600" />
                          {n.email_recipient} ({n.email_status})
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* INVENTORY LEDGER TAB */}
          {activeTab === 'inventory' && (
            <div className="space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200">
                <div className="relative flex-1 max-w-md">
                  <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    type="text"
                    value={medSearch}
                    onChange={(e) => setMedSearch(e.target.value)}
                    placeholder="Search SKU, brand, molecule, category, or rack..."
                    className="w-full pl-10 pr-4 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:border-indigo-600"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    { id: 'ALL', label: 'All SKUs' },
                    { id: 'OUT_OF_STOCK', label: 'Out of Stock' },
                    { id: 'LOW_STOCK', label: 'Low Stock' },
                    { id: 'IN_STOCK', label: 'Healthy' },
                    { id: 'COLD_CHAIN', label: 'Cold-Chain (2-8°C)' },
                  ].map((f) => (
                    <button
                      key={f.id}
                      onClick={() => setStockFilter(f.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                        stockFilter === f.id
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase">
                      <th className="py-3 px-4">SKU &amp; Medicine</th>
                      <th className="py-3 px-4">Category &amp; Storage</th>
                      <th className="py-3 px-4">Available vs Reorder</th>
                      <th className="py-3 px-4">Nearest Expiry</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Stock Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {filteredMedicines.map((m) => {
                      const pct = Math.min(
                        100,
                        Math.round(
                          (m.available_stock /
                            Math.max(m.reorder_level * 2, 1)) *
                            100
                        )
                      );
                      return (
                        <tr key={m.id} className="hover:bg-slate-50/70">
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-slate-900">
                                {m.name} ({m.strength})
                              </span>
                              {m.requires_cold_chain === 1 && (
                                <Snowflake className="h-3.5 w-3.5 text-sky-500" />
                              )}
                            </div>
                            <div className="text-slate-500">
                              <span className="font-mono">{m.sku}</span> &bull;{' '}
                              {m.generic_name}
                            </div>
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="font-medium text-slate-800">
                              {m.category} ({m.dosage_form})
                            </div>
                            <div className="text-slate-500">
                              Location: {m.storage_location}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 min-w-[170px]">
                            <div className="flex items-center justify-between font-semibold text-slate-800">
                              <span>
                                {m.available_stock} {m.unit}
                              </span>
                              <span className="text-[11px] text-slate-400 font-normal">
                                Min: {m.reorder_level}
                              </span>
                            </div>
                            <div className="w-full h-1.5 rounded-full bg-slate-100 mt-1.5 overflow-hidden">
                              <div
                                className={`h-full rounded-full ${
                                  m.stock_status === 'OUT_OF_STOCK'
                                    ? 'bg-rose-500'
                                    : m.stock_status === 'LOW_STOCK'
                                    ? 'bg-amber-500'
                                    : 'bg-emerald-500'
                                }`}
                                style={{ width: `${Math.max(pct, 4)}%` }}
                              />
                            </div>
                          </td>
                          <td className="py-3.5 px-4">
                            {m.nearest_expiry ? (
                              <div>
                                <div className="font-medium text-slate-800">
                                  {m.nearest_expiry}
                                </div>
                                <div className="text-[11px] text-slate-500">
                                  {m.batch_count} active batch(es)
                                </div>
                              </div>
                            ) : (
                              <span className="text-slate-400">No stock</span>
                            )}
                          </td>
                          <td className="py-3.5 px-4">
                            <span
                              className={`px-2.5 py-1 rounded-full font-semibold text-[11px] ${
                                m.stock_status === 'OUT_OF_STOCK'
                                  ? 'bg-rose-100 text-rose-800'
                                  : m.stock_status === 'LOW_STOCK'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-emerald-100 text-emerald-800'
                              }`}
                            >
                              {m.stock_status.replace('_', ' ')}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-right space-x-1.5">
                            <button
                              onClick={() => openReceiveBatchForMedicine(m)}
                              className="px-2.5 py-1 rounded-lg border border-slate-300 hover:bg-slate-50 font-semibold text-slate-700"
                            >
                              + Batch
                            </button>
                            <button
                              onClick={() => openQuickRestockPO(m)}
                              className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-semibold"
                            >
                              Restock PO
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* BATCHES & AUDIT TRAIL TAB */}
          {activeTab === 'batches' && (
            <div className="grid lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">
                      Medicine Batch &amp; Expiry Ledger (FEFO Sorted)
                    </h2>
                    <p className="text-xs text-slate-500">
                      Earliest-expiring valid batches are deducted first during
                      Rx dispensing
                    </p>
                  </div>
                  <button
                    onClick={() => {
                      setBatchForm((p) => ({
                        ...p,
                        medicine_id: medicines[0]?.id || 0,
                        supplier_id: suppliers[0]?.id || 0,
                      }));
                      setShowAddBatchModal(true);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
                  >
                    + Add Batch
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase">
                        <th className="py-3 px-4">Batch #</th>
                        <th className="py-3 px-4">Medicine</th>
                        <th className="py-3 px-4">Expiry</th>
                        <th className="py-3 px-4">Remaining</th>
                        <th className="py-3 px-4 text-right">Cycle Audit</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {batches.map((b) => {
                        const dLeft = daysUntil(b.expiry_date);
                        const isExpired = dLeft !== null && dLeft < 0;
                        const isSoon =
                          dLeft !== null && dLeft >= 0 && dLeft <= 90;
                        return (
                          <tr key={b.id} className="hover:bg-slate-50/70">
                            <td className="py-3 px-4 font-mono font-semibold text-slate-900">
                              {b.batch_number}
                            </td>
                            <td className="py-3 px-4">
                              <div className="font-semibold text-slate-900">
                                {b.medicine_name}
                              </div>
                              <div className="text-slate-500">
                                {b.supplier_name || 'Direct Intake'}
                              </div>
                            </td>
                            <td className="py-3 px-4">
                              <div className="font-medium text-slate-800">
                                {b.expiry_date}
                              </div>
                              <span
                                className={`inline-block mt-0.5 text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                                  isExpired
                                    ? 'bg-rose-100 text-rose-800'
                                    : isSoon
                                    ? 'bg-amber-100 text-amber-800'
                                    : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                {isExpired ? 'EXPIRED' : `${dLeft}d remaining`}
                              </span>
                            </td>
                            <td className="py-3 px-4 font-semibold text-slate-900">
                              {b.quantity_remaining}{' '}
                              <span className="text-slate-400 font-normal">
                                / {b.quantity_received}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right space-x-1">
                              <button
                                onClick={() => handleAdjustBatch(b.id, 10)}
                                className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 font-semibold text-slate-700"
                                title="Audit +10 units"
                              >
                                +10
                              </button>
                              {b.quantity_remaining > 0 && (
                                <button
                                  onClick={() => handleAdjustBatch(b.id, -5)}
                                  className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 font-semibold text-slate-700"
                                  title="Audit -5 units"
                                >
                                  -5
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Stock Movement Audit Trail */}
              <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200">
                  <h2 className="text-sm font-bold text-slate-900">
                    Stock Movement Ledger
                  </h2>
                  <p className="text-xs text-slate-500">
                    Immutable trace of intakes, dispenses &amp; audits
                  </p>
                </div>
                <div className="divide-y divide-slate-100 max-h-[560px] overflow-y-auto">
                  {movements.map((mv) => {
                    const positive = mv.quantity_change > 0;
                    return (
                      <div key={mv.id} className="p-3.5 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-slate-900">
                            {mv.medicine_name}
                          </span>
                          <span
                            className={`inline-flex items-center gap-0.5 font-bold ${
                              positive ? 'text-emerald-700' : 'text-rose-700'
                            }`}
                          >
                            {positive ? (
                              <ArrowUpRight className="h-3.5 w-3.5" />
                            ) : (
                              <ArrowDownRight className="h-3.5 w-3.5" />
                            )}
                            {positive
                              ? `+${mv.quantity_change}`
                              : mv.quantity_change}
                          </span>
                        </div>
                        <div className="text-slate-600 mt-0.5">
                          {mv.reference_note}
                        </div>
                        <div className="text-[11px] text-slate-400 mt-1 flex justify-between">
                          <span>{mv.movement_type}</span>
                          <span>{mv.performed_by_name || 'System'}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* DISPENSING QUEUE TAB */}
          {activeTab === 'dispensing' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200">
                <div className="flex items-center gap-2">
                  {[
                    { id: 'PENDING', label: 'Pending Fulfillment' },
                    { id: 'DISPENSED', label: 'Dispensed History' },
                    { id: 'ALL', label: 'All Prescriptions' },
                  ].map((f) => (
                    <button
                      key={f.id}
                      onClick={() => setRxFilter(f.id)}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                        rxFilter === f.id
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                <span className="text-xs text-slate-500">
                  Dispensing deducts via FEFO and dispatches SMS/Email dosage
                  guide to the patient
                </span>
              </div>

              <div className="space-y-4">
                {filteredRx.map((rx) => {
                  const isActionable =
                    rx.status === 'PENDING' ||
                    rx.status === 'PARTIALLY_DISPENSED';
                  return (
                    <div
                      key={rx.id}
                      className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-100">
                        <div>
                          <div className="flex items-center gap-2.5">
                            <span className="font-mono font-bold text-sm text-indigo-700">
                              {rx.rx_number}
                            </span>
                            <span className="font-bold text-sm text-slate-900">
                              {rx.patient_name}
                            </span>
                            <span className="text-xs font-mono text-slate-500">
                              {rx.patient_mrn}
                            </span>
                            {rx.patient_allergies &&
                              rx.patient_allergies.toLowerCase() !==
                                'none known' && (
                                <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800">
                                  Allergy: {rx.patient_allergies}
                                </span>
                              )}
                          </div>
                          <div className="text-xs text-slate-600 mt-1">
                            <strong>Prescriber:</strong> {rx.doctor_name} (
                            {rx.doctor_department}) &bull;{' '}
                            <strong>Indication:</strong> {rx.diagnosis_summary}
                          </div>
                          {rx.notes && (
                            <div className="text-xs text-teal-800 mt-1">
                              <strong>Doctor Note:</strong> {rx.notes}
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
                        {rx.items.map((item) => {
                          const remNeeded =
                            item.quantity_prescribed - item.quantity_dispensed;
                          const short =
                            isActionable &&
                            (item.available_stock || 0) < remNeeded;
                          return (
                            <div
                              key={item.id}
                              className={`p-3 rounded-xl border text-xs flex items-center justify-between ${
                                short
                                  ? 'bg-rose-50/50 border-rose-200'
                                  : 'bg-slate-50 border-slate-200'
                              }`}
                            >
                              <div>
                                <div className="font-semibold text-slate-900">
                                  {item.medicine_name} ({item.strength})
                                </div>
                                <div className="text-slate-500 mt-0.5">
                                  {item.dosage_instruction} (
                                  {item.duration_days}d)
                                </div>
                              </div>
                              <div className="text-right shrink-0 ml-3">
                                <div className="font-bold text-slate-900">
                                  {item.quantity_dispensed} /{' '}
                                  {item.quantity_prescribed}
                                </div>
                                <div
                                  className={`text-[11px] font-medium ${
                                    short
                                      ? 'text-rose-700'
                                      : 'text-emerald-700'
                                  }`}
                                >
                                  Stock: {item.available_stock}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {isActionable ? (
                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2">
                          <input
                            type="text"
                            value={pharmacistNotesMap[rx.id] || ''}
                            onChange={(e) =>
                              setPharmacistNotesMap({
                                ...pharmacistNotesMap,
                                [rx.id]: e.target.value,
                              })
                            }
                            placeholder="Optional pharmacist verification / patient counselling note..."
                            className="flex-1 px-3.5 py-2 text-xs rounded-xl border border-slate-300"
                          />
                          <button
                            onClick={() => handleDispensePrescription(rx.id)}
                            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shrink-0"
                          >
                            <PackageCheck className="h-4 w-4" />
                            Dispense via FEFO
                          </button>
                        </div>
                      ) : (
                        rx.pharmacist_notes && (
                          <div className="text-xs text-slate-600 bg-slate-50 rounded-xl px-3.5 py-2">
                            <strong>Dispensing Record:</strong>{' '}
                            {rx.pharmacist_notes} ({rx.dispensed_by_name})
                          </div>
                        )
                      )}
                    </div>
                  );
                })}
                {filteredRx.length === 0 && (
                  <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
                    No prescriptions matching this queue filter.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* SUPPLY CHAIN & PURCHASE ORDERS TAB */}
          {activeTab === 'supply_chain' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    Pharmaceutical Procurement &amp; Vendor Pipeline
                  </h2>
                  <p className="text-xs text-slate-500">
                    Receiving a shipment creates batches AND sends instant
                    &ldquo;Medicine Arrived&rdquo; SMS &amp; Email alerts to
                    waiting patients
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setShowAddSupplierModal(true)}
                    className="px-3.5 py-2 rounded-xl border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-700"
                  >
                    + Onboard Supplier
                  </button>
                  <button
                    onClick={() => {
                      setPoForm({
                        supplier_id: suppliers[0]?.id || 0,
                        priority: 'STANDARD',
                        notes: '',
                        items: [
                          {
                            medicine_id: medicines[0]?.id || 0,
                            quantity_ordered: 200,
                            unit_cost: 15,
                          },
                        ],
                      });
                      setShowCreatePOModal(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
                  >
                    <Plus className="h-4 w-4" />
                    New Purchase Order
                  </button>
                </div>
              </div>

              <div className="space-y-4">
                {purchaseOrders.map((po) => (
                  <div
                    key={po.id}
                    className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-100">
                      <div>
                        <div className="flex items-center gap-2.5">
                          <span className="font-mono font-bold text-sm text-indigo-700">
                            {po.po_number}
                          </span>
                          <span className="font-bold text-sm text-slate-900">
                            {po.supplier_name}
                          </span>
                          <span
                            className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${
                              po.priority === 'CRITICAL_STOCKOUT'
                                ? 'bg-rose-100 text-rose-800'
                                : po.priority === 'URGENT'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {po.priority.replace('_', ' ')}
                          </span>
                        </div>
                        <div className="text-xs text-slate-500 mt-1">
                          Created by {po.created_by_name} &bull; Expected
                          Delivery: <strong>{po.expected_delivery}</strong>{' '}
                          &bull; Order Total:{' '}
                          <strong>
                            ₹{po.total_amount.toLocaleString('en-IN')}
                          </strong>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 text-xs font-semibold px-3 py-1 rounded-full ${
                            po.status === 'RECEIVED'
                              ? 'bg-emerald-100 text-emerald-800'
                              : po.status === 'IN_TRANSIT'
                              ? 'bg-blue-100 text-blue-800'
                              : 'bg-indigo-100 text-indigo-800'
                          }`}
                        >
                          {po.status === 'RECEIVED' && (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          )}
                          {po.status.replace('_', ' ')}
                        </span>

                        {po.status === 'ORDERED' && (
                          <button
                            onClick={() =>
                              handleUpdatePOStatus(po.id, 'IN_TRANSIT')
                            }
                            className="px-3 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-700"
                          >
                            Mark In Transit
                          </button>
                        )}
                        {(po.status === 'ORDERED' ||
                          po.status === 'IN_TRANSIT') && (
                          <button
                            onClick={() =>
                              handleUpdatePOStatus(po.id, 'RECEIVED')
                            }
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                          >
                            Receive Shipment into Stock
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {po.items.map((item) => (
                        <div
                          key={item.id}
                          className="p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs flex items-center justify-between"
                        >
                          <div>
                            <div className="font-semibold text-slate-900">
                              {item.medicine_name} ({item.strength})
                            </div>
                            <div className="text-slate-500">
                              {item.sku}
                              {item.batch_number_assigned &&
                                ` • Batch ${item.batch_number_assigned}`}
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="font-bold text-slate-900">
                              {item.quantity_ordered} units
                            </div>
                            <div className="text-slate-500">
                              ₹{item.unit_cost}/unit
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>

                    {po.notes && (
                      <div className="text-xs text-slate-600">{po.notes}</div>
                    )}
                  </div>
                ))}
              </div>

              <div>
                <h3 className="text-sm font-bold text-slate-900 mb-3">
                  Approved Pharmaceutical Distributors ({suppliers.length})
                </h3>
                <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {suppliers.map((s) => (
                    <div
                      key={s.id}
                      className="bg-white rounded-2xl border border-slate-200 p-4 text-xs space-y-1.5"
                    >
                      <div className="font-bold text-slate-900 text-sm">
                        {s.name}
                      </div>
                      <div className="text-indigo-700 font-medium">
                        {s.category_focus}
                      </div>
                      <div className="text-slate-500">
                        Contact: {s.contact_person} &bull; {s.phone}
                      </div>
                      <div className="pt-2 flex items-center justify-between border-t border-slate-100 text-[11px] font-semibold text-slate-700">
                        <span>Lead Time: {s.lead_time_days}d</span>
                        <span className="text-emerald-700">
                          SLA ★ {s.reliability_rating}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* MODAL: Add New Medicine SKU */}
      {showAddSkuModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-xl max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-slate-900">
                Add New Medicine SKU to Hospital Formulary
              </h2>
              <button
                onClick={() => setShowAddSkuModal(false)}
                className="p-1 rounded-lg hover:bg-slate-100"
              >
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>
            <form onSubmit={handleCreateSku} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    SKU Code *
                  </label>
                  <input
                    required
                    value={skuForm.sku}
                    onChange={(e) =>
                      setSkuForm({ ...skuForm, sku: e.target.value })
                    }
                    placeholder="MED-CIP-500"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 uppercase"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Brand Name *
                  </label>
                  <input
                    required
                    value={skuForm.name}
                    onChange={(e) =>
                      setSkuForm({ ...skuForm, name: e.target.value })
                    }
                    placeholder="Ciplox 500"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Strength *
                  </label>
                  <input
                    required
                    value={skuForm.strength}
                    onChange={(e) =>
                      setSkuForm({ ...skuForm, strength: e.target.value })
                    }
                    placeholder="500 mg"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Generic Molecule *
                  </label>
                  <input
                    required
                    value={skuForm.generic_name}
                    onChange={(e) =>
                      setSkuForm({ ...skuForm, generic_name: e.target.value })
                    }
                    placeholder="Ciprofloxacin HCl"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Therapeutic Category
                  </label>
                  <select
                    value={skuForm.category}
                    onChange={(e) =>
                      setSkuForm({ ...skuForm, category: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                  >
                    {[
                      'Antibiotics',
                      'Cardiovascular',
                      'Antidiabetic',
                      'Analgesics',
                      'Respiratory',
                      'Gastrointestinal',
                      'Emergency & Critical',
                    ].map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Dosage Form
                  </label>
                  <select
                    value={skuForm.dosage_form}
                    onChange={(e) =>
                      setSkuForm({ ...skuForm, dosage_form: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                  >
                    {[
                      'Tablet',
                      'Capsule',
                      'Vial',
                      'Injection Pen',
                      'Inhaler',
                      'Syrup',
                    ].map((f) => (
                      <option key={f}>{f}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Reorder Level
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={skuForm.reorder_level}
                    onChange={(e) =>
                      setSkuForm({
                        ...skuForm,
                        reorder_level: Number(e.target.value),
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Unit Price (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.5"
                    value={skuForm.unit_price}
                    onChange={(e) =>
                      setSkuForm({
                        ...skuForm,
                        unit_price: Number(e.target.value),
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Rack / Vault
                  </label>
                  <input
                    value={skuForm.storage_location}
                    onChange={(e) =>
                      setSkuForm({
                        ...skuForm,
                        storage_location: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={skuForm.requires_cold_chain}
                  onChange={(e) =>
                    setSkuForm({
                      ...skuForm,
                      requires_cold_chain: e.target.checked,
                    })
                  }
                />
                Requires Cold-Chain Storage (2–8°C)
              </label>

              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                <div className="font-bold text-slate-800">
                  Optional Opening Stock Batch
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-0.5">
                      Batch Number
                    </label>
                    <input
                      value={skuForm.initial_batch_number}
                      onChange={(e) =>
                        setSkuForm({
                          ...skuForm,
                          initial_batch_number: e.target.value,
                        })
                      }
                      placeholder="LOT-26A1"
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-0.5">
                      Opening Qty
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={skuForm.initial_quantity}
                      onChange={(e) =>
                        setSkuForm({
                          ...skuForm,
                          initial_quantity: Number(e.target.value),
                        })
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-0.5">
                      Expiry Date
                    </label>
                    <input
                      type="date"
                      value={skuForm.initial_expiry_date}
                      onChange={(e) =>
                        setSkuForm({
                          ...skuForm,
                          initial_expiry_date: e.target.value,
                        })
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                    />
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddSkuModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 font-semibold text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold"
                >
                  Save Formulary SKU
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Receive Direct Batch */}
      {showAddBatchModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-slate-900">
                Receive Medicine Stock Batch
              </h2>
              <button
                onClick={() => setShowAddBatchModal(false)}
                className="p-1 rounded-lg hover:bg-slate-100"
              >
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>
            <form onSubmit={handleAddBatch} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Medicine *
                </label>
                <select
                  required
                  value={batchForm.medicine_id}
                  onChange={(e) =>
                    setBatchForm({
                      ...batchForm,
                      medicine_id: Number(e.target.value),
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                >
                  {medicines.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.strength}) — {m.sku}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Batch Number *
                  </label>
                  <input
                    required
                    value={batchForm.batch_number}
                    onChange={(e) =>
                      setBatchForm({
                        ...batchForm,
                        batch_number: e.target.value,
                      })
                    }
                    placeholder="BATCH-27K1"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 uppercase"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Expiry Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={batchForm.expiry_date}
                    onChange={(e) =>
                      setBatchForm({
                        ...batchForm,
                        expiry_date: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Quantity Received *
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={batchForm.quantity}
                    onChange={(e) =>
                      setBatchForm({
                        ...batchForm,
                        quantity: Number(e.target.value),
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Unit Cost (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.5"
                    value={batchForm.unit_cost}
                    onChange={(e) =>
                      setBatchForm({
                        ...batchForm,
                        unit_cost: Number(e.target.value),
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddBatchModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 font-semibold text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold"
                >
                  Add to Inventory
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Create Supplier Restock Purchase Order */}
      {showCreatePOModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-xl max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Issue Pharmaceutical Restock Purchase Order
                </h2>
                <p className="text-xs text-slate-500">
                  Procure stock from contracted pharma supply chain partners
                </p>
              </div>
              <button
                onClick={() => setShowCreatePOModal(false)}
                className="p-1 rounded-lg hover:bg-slate-100"
              >
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>

            <form onSubmit={handleCreatePO} className="space-y-4 text-xs">
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Supplier *
                  </label>
                  <select
                    required
                    value={poForm.supplier_id}
                    onChange={(e) =>
                      setPoForm({
                        ...poForm,
                        supplier_id: Number(e.target.value),
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                  >
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.lead_time_days}d lead time)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Order Priority
                  </label>
                  <select
                    value={poForm.priority}
                    onChange={(e) =>
                      setPoForm({
                        ...poForm,
                        priority: e.target.value as
                          | 'STANDARD'
                          | 'URGENT'
                          | 'CRITICAL_STOCKOUT',
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                  >
                    <option value="STANDARD">STANDARD</option>
                    <option value="URGENT">URGENT</option>
                    <option value="CRITICAL_STOCKOUT">CRITICAL STOCKOUT</option>
                  </select>
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800">
                    Order Line Items
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setPoForm({
                        ...poForm,
                        items: [
                          ...poForm.items,
                          {
                            medicine_id: medicines[0]?.id || 0,
                            quantity_ordered: 150,
                            unit_cost: 12,
                          },
                        ],
                      })
                    }
                    className="text-indigo-600 font-semibold hover:underline"
                  >
                    + Add Line
                  </button>
                </div>

                {poForm.items.map((item, idx) => (
                  <div
                    key={idx}
                    className="grid sm:grid-cols-12 gap-2 items-center p-3 rounded-xl bg-slate-50 border border-slate-200"
                  >
                    <div className="sm:col-span-6">
                      <select
                        value={item.medicine_id}
                        onChange={(e) => {
                          const updated = [...poForm.items];
                          updated[idx].medicine_id = Number(e.target.value);
                          setPoForm({ ...poForm, items: updated });
                        }}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                      >
                        {medicines.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name} ({m.strength}) — Stock: {m.available_stock}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-3">
                      <input
                        type="number"
                        min={1}
                        required
                        value={item.quantity_ordered}
                        onChange={(e) => {
                          const updated = [...poForm.items];
                          updated[idx].quantity_ordered = Number(
                            e.target.value
                          );
                          setPoForm({ ...poForm, items: updated });
                        }}
                        placeholder="Qty"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <input
                        type="number"
                        min={0}
                        step="0.5"
                        required
                        value={item.unit_cost}
                        onChange={(e) => {
                          const updated = [...poForm.items];
                          updated[idx].unit_cost = Number(e.target.value);
                          setPoForm({ ...poForm, items: updated });
                        }}
                        placeholder="₹ Cost"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                      />
                    </div>
                    <div className="sm:col-span-1 text-right">
                      {poForm.items.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setPoForm({
                              ...poForm,
                              items: poForm.items.filter((_, i) => i !== idx),
                            })
                          }
                          className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Procurement / Cold-Chain Dispatch Notes
                </label>
                <input
                  value={poForm.notes}
                  onChange={(e) =>
                    setPoForm({ ...poForm, notes: e.target.value })
                  }
                  placeholder="Delivery gate or temperature logger instructions..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreatePOModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 font-semibold text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold"
                >
                  Issue Purchase Order
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Onboard New Pharmaceutical Supplier */}
      {showAddSupplierModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-slate-900">
                Onboard Pharmaceutical Supplier
              </h2>
              <button
                onClick={() => setShowAddSupplierModal(false)}
                className="p-1 rounded-lg hover:bg-slate-100"
              >
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>
            <form onSubmit={handleCreateSupplier} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Company Name *
                </label>
                <input
                  required
                  value={supForm.name}
                  onChange={(e) =>
                    setSupForm({ ...supForm, name: e.target.value })
                  }
                  placeholder="BioTrust Hospital Distributors"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Contact Person *
                  </label>
                  <input
                    required
                    value={supForm.contact_person}
                    onChange={(e) =>
                      setSupForm({
                        ...supForm,
                        contact_person: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Lead Time (Days)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={supForm.lead_time_days}
                    onChange={(e) =>
                      setSupForm({
                        ...supForm,
                        lead_time_days: Number(e.target.value),
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Email *
                  </label>
                  <input
                    type="email"
                    required
                    value={supForm.email}
                    onChange={(e) =>
                      setSupForm({ ...supForm, email: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Phone *
                  </label>
                  <input
                    required
                    value={supForm.phone}
                    onChange={(e) =>
                      setSupForm({ ...supForm, phone: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Formulary Specialty Focus
                </label>
                <input
                  value={supForm.category_focus}
                  onChange={(e) =>
                    setSupForm({ ...supForm, category_focus: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddSupplierModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 font-semibold text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold"
                >
                  Save Supplier
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
