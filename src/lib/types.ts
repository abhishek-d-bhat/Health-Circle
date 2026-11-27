export type UserRole = 'DOCTOR' | 'PHARMACY_ADMIN';

export interface AuthUser {
  id: number;
  full_name: string;
  email: string;
  role: UserRole;
  department: string;
  sub_role: string;
  license_or_staff_id: string;
}

export interface Patient {
  id: number;
  mrn: string;
  full_name: string;
  date_of_birth: string;
  gender: string;
  blood_group: string;
  phone: string;
  email: string;
  address: string;
  allergies: string;
  chronic_conditions: string;
  primary_doctor_id: number | null;
  primary_doctor_name?: string;
  created_at: string;
}

export interface Consultation {
  id: number;
  patient_id: number;
  patient_name?: string;
  patient_mrn?: string;
  doctor_id: number;
  doctor_name?: string;
  scheduled_at: string;
  visit_type: string;
  status: 'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED' | 'NO_SHOW';
  chief_complaint: string;
  diagnosis: string;
  vitals_bp: string;
  vitals_hr: number | null;
  vitals_temp: number | null;
  clinical_notes: string;
  next_followup_date: string | null;
  created_at: string;
}

export interface Medicine {
  id: number;
  sku: string;
  name: string;
  generic_name: string;
  category: string;
  dosage_form: string;
  strength: string;
  unit: string;
  reorder_level: number;
  unit_price: number;
  storage_location: string;
  requires_cold_chain: number;
  preferred_supplier_id: number | null;
  preferred_supplier_name?: string;
  available_stock: number;
  expired_stock: number;
  nearest_expiry: string | null;
  batch_count: number;
  stock_status: 'IN_STOCK' | 'LOW_STOCK' | 'OUT_OF_STOCK';
}

export interface MedicineBatch {
  id: number;
  medicine_id: number;
  medicine_name?: string;
  sku?: string;
  batch_number: string;
  expiry_date: string;
  quantity_received: number;
  quantity_remaining: number;
  unit_cost: number;
  supplier_id: number | null;
  supplier_name?: string;
  received_at: string;
}

export interface StockMovement {
  id: number;
  medicine_id: number;
  medicine_name?: string;
  sku?: string;
  batch_id: number | null;
  batch_number?: string;
  movement_type: 'RESTOCK_IN' | 'DISPENSE_OUT' | 'ADJUSTMENT' | 'EXPIRED_WRITE_OFF' | 'INITIAL_SEED';
  quantity_change: number;
  reference_note: string;
  performed_by: number | null;
  performed_by_name?: string;
  created_at: string;
}

export interface PrescriptionItem {
  id: number;
  prescription_id: number;
  medicine_id: number;
  medicine_name?: string;
  sku?: string;
  strength?: string;
  dosage_form?: string;
  available_stock?: number;
  dosage_instruction: string;
  duration_days: number;
  quantity_prescribed: number;
  quantity_dispensed: number;
}

export interface Prescription {
  id: number;
  rx_number: string;
  patient_id: number;
  patient_name?: string;
  patient_mrn?: string;
  patient_allergies?: string;
  doctor_id: number;
  doctor_name?: string;
  doctor_department?: string;
  consultation_id: number | null;
  diagnosis_summary: string;
  notes: string;
  status: 'PENDING' | 'DISPENSED' | 'PARTIALLY_DISPENSED' | 'CANCELLED';
  dispensed_by: number | null;
  dispensed_by_name?: string;
  dispensed_at: string | null;
  pharmacist_notes: string | null;
  created_at: string;
  items: PrescriptionItem[];
}

export interface Supplier {
  id: number;
  name: string;
  contact_person: string;
  email: string;
  phone: string;
  lead_time_days: number;
  reliability_rating: number;
  category_focus: string;
  status: string;
}

export interface PurchaseOrderItem {
  id: number;
  purchase_order_id: number;
  medicine_id: number;
  medicine_name?: string;
  sku?: string;
  strength?: string;
  quantity_ordered: number;
  unit_cost: number;
  batch_number_assigned: string | null;
  expiry_date_assigned: string | null;
}

export interface PurchaseOrder {
  id: number;
  po_number: string;
  supplier_id: number;
  supplier_name?: string;
  supplier_lead_time?: number;
  created_by: number;
  created_by_name?: string;
  status: 'ORDERED' | 'IN_TRANSIT' | 'RECEIVED' | 'CANCELLED';
  priority: 'STANDARD' | 'URGENT' | 'CRITICAL_STOCKOUT';
  expected_delivery: string;
  received_at: string | null;
  total_amount: number;
  notes: string;
  created_at: string;
  items: PurchaseOrderItem[];
}
