export type UserRole = 'DOCTOR' | 'PHARMACY_ADMIN' | 'PATIENT';

export interface AuthUser {
  id: number;
  full_name: string;
  email: string;
  role: UserRole;
  department: string;
  sub_role: string;
  license_or_staff_id: string;
}

export interface DoctorDirectoryItem {
  id: number;
  full_name: string;
  department: string;
  sub_role: string;
}

export interface Patient {
  id: number;
  user_id?: number | null;
  mrn: string;
  full_name: string;
  date_of_birth: string;
  gender: string;
  blood_group: string;
  phone: string;
  email: string;
  address: string;
  emergency_contact: string;
  allergies: string;
  chronic_conditions: string;
  medical_history: string;
  prior_appointment_history: string;
  behavior_patterns: string;
  care_ideologies: string;
  general_case_notes: string;
  home_doctor_auto_recognize: number;
  preferred_general_channel: string;
  recognition_code: string;
  primary_doctor_id: number | null;
  primary_doctor_name?: string;
  primary_doctor_department?: string;
  created_at: string;
}

export type ConsultationStatus =
  | 'PENDING_ADMIN_APPROVAL'
  | 'SCHEDULED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'NO_SHOW'
  | 'REJECTED';

export interface Consultation {
  id: number;
  patient_id: number;
  patient_name?: string;
  patient_mrn?: string;
  patient_phone?: string;
  patient_email?: string;
  patient_behavior_patterns?: string;
  patient_care_ideologies?: string;
  doctor_id: number;
  doctor_name?: string;
  doctor_department?: string;
  scheduled_at: string;
  visit_type: string;
  status: ConsultationStatus;
  booked_by_role?: string;
  is_home_doctor_general_case?: number;
  auto_recognized_snapshot?: string;
  admin_approved_by?: number | null;
  admin_approved_by_name?: string | null;
  admin_confirmed_at?: string | null;
  admin_notes?: string;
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
  movement_type:
    | 'RESTOCK_IN'
    | 'DISPENSE_OUT'
    | 'ADJUSTMENT'
    | 'EXPIRED_WRITE_OFF'
    | 'INITIAL_SEED';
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

export type NotificationCategory =
  | 'DOSAGE_REMINDER'
  | 'STOCK_ARRIVED'
  | 'APPOINTMENT_UPDATE'
  | 'PRESCRIPTION_ISSUED';

export interface PatientNotification {
  id: number;
  patient_id: number;
  patient_name?: string;
  patient_mrn?: string;
  category: NotificationCategory;
  title: string;
  message: string;
  phone_recipient: string;
  email_recipient: string;
  sms_status: string;
  email_status: string;
  sms_payload: string;
  is_read: number;
  related_entity_type: string;
  related_entity_id: number | null;
  created_at: string;
}

export type DoseSlot = 'MORNING' | 'AFTERNOON' | 'NIGHT';

export interface DosageScheduleItem {
  prescription_item_id: number;
  prescription_id: number;
  rx_number: string;
  medicine_id: number;
  medicine_name: string;
  generic_name: string;
  strength: string;
  dosage_form: string;
  dosage_instruction: string;
  duration_days: number;
  slot: DoseSlot;
  slot_time_label: string;
  taken_today: boolean;
  taken_at: string | null;
  pharmacy_availability: 'AVAILABLE' | 'LOW_STOCK' | 'OUT_OF_STOCK';
}

export interface PatientSanitizedRxItem {
  id: number;
  medicine_id: number;
  medicine_name: string;
  generic_name: string;
  strength: string;
  dosage_form: string;
  dosage_instruction: string;
  duration_days: number;
  quantity_prescribed: number;
  quantity_dispensed: number;
  pharmacy_availability: 'AVAILABLE' | 'LOW_STOCK' | 'OUT_OF_STOCK';
  waiting_restock_alert: boolean;
}

export interface PatientSanitizedPrescription {
  id: number;
  rx_number: string;
  doctor_name: string;
  doctor_department: string;
  diagnosis_summary: string;
  notes: string;
  status: 'PENDING' | 'DISPENSED' | 'PARTIALLY_DISPENSED' | 'CANCELLED';
  dispensed_at: string | null;
  pharmacist_notes: string | null;
  created_at: string;
  items: PatientSanitizedRxItem[];
}
