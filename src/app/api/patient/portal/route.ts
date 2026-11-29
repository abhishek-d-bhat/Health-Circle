import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { requireRole } from '@/lib/session';
import {
  dispatchPatientNotification,
  parseDosageSlots,
} from '@/lib/notifications';
import type {
  DosageScheduleItem,
  DoseSlot,
  Patient,
  PatientSanitizedPrescription,
} from '@/lib/types';

function resolvePatientRecord(
  db: ReturnType<typeof getDb>,
  userId: number,
  email: string
): Patient | undefined {
  return db
    .prepare(
      `SELECT
         p.*,
         u.full_name AS primary_doctor_name,
         u.department AS primary_doctor_department
       FROM patients p
       LEFT JOIN users u ON u.id = p.primary_doctor_id
       WHERE p.user_id = ? OR LOWER(p.email) = LOWER(?)
       LIMIT 1`
    )
    .get(userId, email) as unknown as Patient | undefined;
}

export async function GET() {
  const auth = await requireRole(['PATIENT']);
  if ('error' in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const db = getDb();
  const patient = resolvePatientRecord(db, auth.user.id, auth.user.email);

  if (!patient) {
    return NextResponse.json(
      { error: 'Patient medical profile not found.' },
      { status: 404 }
    );
  }

  // Ensure user_id link is persisted if matched via email (auto-recognition on login!)
  if (!patient.user_id) {
    db.prepare('UPDATE patients SET user_id = ? WHERE id = ?').run(
      auth.user.id,
      patient.id
    );
  }

  const doctors = db
    .prepare(
      `SELECT id, full_name, department, sub_role
       FROM users
       WHERE role = 'DOCTOR'
       ORDER BY full_name ASC`
    )
    .all();

  const rxRows = db
    .prepare(
      `SELECT
         r.id, r.rx_number, r.diagnosis_summary, r.notes, r.status,
         r.dispensed_at, r.pharmacist_notes, r.created_at,
         d.full_name AS doctor_name,
         d.department AS doctor_department
       FROM prescriptions r
       JOIN users d ON d.id = r.doctor_id
       WHERE r.patient_id = ?
       ORDER BY r.id DESC`
    )
    .all(patient.id) as Array<Record<string, unknown>>;

  const rxItems = db
    .prepare(
      `SELECT
         pi.id, pi.prescription_id, pi.medicine_id, pi.dosage_instruction,
         pi.duration_days, pi.quantity_prescribed, pi.quantity_dispensed,
         m.name AS medicine_name, m.generic_name, m.strength, m.dosage_form, m.reorder_level,
         COALESCE((
           SELECT SUM(b.quantity_remaining)
           FROM medicine_batches b
           WHERE b.medicine_id = m.id AND b.expiry_date >= date('now')
         ), 0) AS raw_avail,
         EXISTS(
           SELECT 1 FROM stock_alert_subscriptions sas
           WHERE sas.patient_id = ? AND sas.medicine_id = m.id AND sas.status = 'WAITING'
         ) AS waiting_sub
       FROM prescription_items pi
       JOIN prescriptions r ON r.id = pi.prescription_id
       JOIN medicines m ON m.id = pi.medicine_id
       WHERE r.patient_id = ?
       ORDER BY pi.id ASC`
    )
    .all(patient.id, patient.id) as Array<Record<string, unknown>>;

  const todayStr = new Date().toISOString().split('T')[0];
  const todayLogs = db
    .prepare(
      `SELECT prescription_item_id, slot, taken_at
       FROM dose_intake_logs
       WHERE patient_id = ? AND dose_date = ? AND status = 'TAKEN'`
    )
    .all(patient.id, todayStr) as Array<{
    prescription_item_id: number;
    slot: DoseSlot;
    taken_at: string;
  }>;

  const takenLookup = new Map<string, string>();
  for (const log of todayLogs) {
    takenLookup.set(`${log.prescription_item_id}:${log.slot}`, log.taken_at);
  }

  const rxNumberById = new Map<number, { rx_number: string; status: string }>();
  for (const r of rxRows) {
    rxNumberById.set(Number(r.id), {
      rx_number: String(r.rx_number),
      status: String(r.status),
    });
  }

  const itemsByRx = new Map<
    number,
    PatientSanitizedPrescription['items']
  >();
  const dailyDosageSchedule: DosageScheduleItem[] = [];

  for (const raw of rxItems) {
    const rxId = Number(raw.prescription_id);
    const avail = Number(raw.raw_avail || 0);
    const reorder = Number(raw.reorder_level || 50);
    const pharmacy_availability: 'AVAILABLE' | 'LOW_STOCK' | 'OUT_OF_STOCK' =
      avail <= 0
        ? 'OUT_OF_STOCK'
        : avail <= reorder
        ? 'LOW_STOCK'
        : 'AVAILABLE';

    const list = itemsByRx.get(rxId) || [];
    list.push({
      id: Number(raw.id),
      medicine_id: Number(raw.medicine_id),
      medicine_name: String(raw.medicine_name),
      generic_name: String(raw.generic_name),
      strength: String(raw.strength),
      dosage_form: String(raw.dosage_form),
      dosage_instruction: String(raw.dosage_instruction),
      duration_days: Number(raw.duration_days),
      quantity_prescribed: Number(raw.quantity_prescribed),
      quantity_dispensed: Number(raw.quantity_dispensed),
      pharmacy_availability,
      waiting_restock_alert: Number(raw.waiting_sub) === 1,
    });
    itemsByRx.set(rxId, list);

    const parentRx = rxNumberById.get(rxId);
    if (parentRx && parentRx.status !== 'CANCELLED') {
      const slots = parseDosageSlots(String(raw.dosage_instruction));
      for (const s of slots) {
        const key = `${Number(raw.id)}:${s.slot}`;
        const takenAt = takenLookup.get(key) || null;
        dailyDosageSchedule.push({
          prescription_item_id: Number(raw.id),
          prescription_id: rxId,
          rx_number: parentRx.rx_number,
          medicine_id: Number(raw.medicine_id),
          medicine_name: String(raw.medicine_name),
          generic_name: String(raw.generic_name),
          strength: String(raw.strength),
          dosage_form: String(raw.dosage_form),
          dosage_instruction: String(raw.dosage_instruction),
          duration_days: Number(raw.duration_days),
          slot: s.slot,
          slot_time_label: s.timeLabel,
          taken_today: Boolean(takenAt),
          taken_at: takenAt,
          pharmacy_availability,
        });
      }
    }
  }

  const prescriptions: PatientSanitizedPrescription[] = rxRows.map((r) => ({
    id: Number(r.id),
    rx_number: String(r.rx_number),
    doctor_name: String(r.doctor_name),
    doctor_department: String(r.doctor_department),
    diagnosis_summary: String(r.diagnosis_summary),
    notes: String(r.notes || ''),
    status: r.status as PatientSanitizedPrescription['status'],
    dispensed_at: r.dispensed_at ? String(r.dispensed_at) : null,
    pharmacist_notes: r.pharmacist_notes ? String(r.pharmacist_notes) : null,
    created_at: String(r.created_at),
    items: itemsByRx.get(Number(r.id)) || [],
  }));

  const appointments = db
    .prepare(
      `SELECT
         c.id, c.doctor_id, c.scheduled_at, c.visit_type, c.status,
         c.booked_by_role, c.is_home_doctor_general_case, c.auto_recognized_snapshot,
         c.admin_notes, c.admin_confirmed_at,
         c.chief_complaint, c.diagnosis, c.next_followup_date, c.created_at,
         u.full_name AS doctor_name,
         u.department AS doctor_department
       FROM consultations c
       JOIN users u ON u.id = c.doctor_id
       WHERE c.patient_id = ?
       ORDER BY c.scheduled_at DESC, c.id DESC`
    )
    .all(patient.id);

  const notifications = db
    .prepare(
      `SELECT *
       FROM notifications
       WHERE patient_id = ?
       ORDER BY id DESC
       LIMIT 50`
    )
    .all(patient.id);

  return NextResponse.json({
    patient,
    doctors,
    prescriptions,
    dailyDosageSchedule,
    appointments,
    notifications,
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireRole(['PATIENT']);
  if ('error' in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = await req.json();
    const action = String(body.action || '');
    const db = getDb();
    const patient = resolvePatientRecord(db, auth.user.id, auth.user.email);

    if (!patient) {
      return NextResponse.json(
        { error: 'Patient profile not found.' },
        { status: 404 }
      );
    }

    // 1. Configure Home / Family Doctor Auto-Recognition System
    if (action === 'UPDATE_HOME_DOCTOR_RECOGNITION') {
      const nextDoctorId = Number(
        body.primary_doctor_id || patient.primary_doctor_id
      );
      const autoRecognize = body.home_doctor_auto_recognize ? 1 : 0;
      const preferred_general_channel = String(
        body.preferred_general_channel || patient.preferred_general_channel
      ).trim();
      const care_ideologies = String(
        body.care_ideologies ?? patient.care_ideologies
      ).trim();
      const emergency_contact = String(
        body.emergency_contact ?? patient.emergency_contact
      ).trim();

      const doctor = db
        .prepare(
          "SELECT id, full_name, department FROM users WHERE id = ? AND role = 'DOCTOR'"
        )
        .get(nextDoctorId) as
        | { id: number; full_name: string; department: string }
        | undefined;

      if (!doctor) {
        return NextResponse.json(
          { error: 'Selected Home Doctor not found.' },
          { status: 404 }
        );
      }

      const docSurname =
        doctor.full_name
          .replace(/^Dr\.?\s*/i, '')
          .trim()
          .split(/\s+/)
          .pop()
          ?.toUpperCase()
          .slice(0, 6) || 'DOC';
      const mrnSuffix = patient.mrn.split('-').pop() || String(1000 + patient.id);
      const newRecognitionCode = `HD-${docSurname}-${mrnSuffix}`;

      db.prepare(
        `UPDATE patients
         SET primary_doctor_id = ?,
             home_doctor_auto_recognize = ?,
             preferred_general_channel = ?,
             care_ideologies = ?,
             emergency_contact = ?,
             recognition_code = ?
         WHERE id = ?`
      ).run(
        doctor.id,
        autoRecognize,
        preferred_general_channel,
        care_ideologies,
        emergency_contact,
        newRecognitionCode,
        patient.id
      );

      await dispatchPatientNotification(db, {
        patientId: patient.id,
        category: 'APPOINTMENT_UPDATE',
        title: `Home Doctor Auto-Recognition ${
          autoRecognize ? 'Enabled' : 'Updated'
        } (${newRecognitionCode})`,
        message: `Your designated Home/Family Doctor is ${doctor.full_name} (${doctor.department}). Auto-Recognition is ${
          autoRecognize ? 'ACTIVE' : 'OFF'
        } — general-case requests will automatically attach your medical history & care preferences.`,
        relatedEntityType: 'PATIENT',
        relatedEntityId: patient.id,
      });

      return NextResponse.json({
        ok: true,
        recognition_code: newRecognitionCode,
        doctor_name: doctor.full_name,
      });
    }

    // 2. Patient Books Appointment (Supports Home-Doctor Auto-Recognized General Cases -> Priority Admin Confirmation)
    if (action === 'BOOK_APPOINTMENT') {
      const useHomeRecognition =
        Boolean(body.use_home_doctor_recognition) ||
        (Number(patient.home_doctor_auto_recognize) === 1 &&
          (!body.doctor_id ||
            Number(body.doctor_id) === Number(patient.primary_doctor_id)));

      const targetDoctorId = useHomeRecognition
        ? Number(patient.primary_doctor_id || body.doctor_id)
        : Number(body.doctor_id || patient.primary_doctor_id);

      const scheduled_at = String(body.scheduled_at || '').trim();
      const visit_type = String(
        body.visit_type ||
          (useHomeRecognition
            ? 'Home-Doctor General Case'
            : 'Outpatient Consultation')
      ).trim();
      const chief_complaint = String(body.chief_complaint || '').trim();

      if (!targetDoctorId || !scheduled_at || !chief_complaint) {
        return NextResponse.json(
          {
            error:
              'Doctor, preferred date/time, and reason for visit are required.',
          },
          { status: 400 }
        );
      }

      const doctor = db
        .prepare(
          "SELECT id, full_name, department FROM users WHERE id = ? AND role = 'DOCTOR'"
        )
        .get(targetDoctorId) as
        | { id: number; full_name: string; department: string }
        | undefined;

      if (!doctor) {
        return NextResponse.json(
          { error: 'Selected doctor was not found.' },
          { status: 404 }
        );
      }

      const autoSnapshot = useHomeRecognition
        ? `[Auto-Recognized ${patient.recognition_code}] Allergies: ${
            patient.allergies
          } | Conditions: ${patient.chronic_conditions} | Care Ideology: ${
            patient.care_ideologies || 'Standard'
          } | Behavior Note: ${patient.behavior_patterns || 'On file'}`
        : '';

      const res = db
        .prepare(
          `INSERT INTO consultations
           (patient_id, doctor_id, scheduled_at, visit_type, status, booked_by_role, is_home_doctor_general_case, auto_recognized_snapshot, chief_complaint)
           VALUES (?, ?, ?, ?, 'PENDING_ADMIN_APPROVAL', 'PATIENT', ?, ?, ?)`
        )
        .run(
          patient.id,
          doctor.id,
          new Date(scheduled_at).toISOString(),
          visit_type,
          useHomeRecognition ? 1 : 0,
          autoSnapshot,
          chief_complaint
        );

      const apptId = Number(res.lastInsertRowid);

      await dispatchPatientNotification(db, {
        patientId: patient.id,
        category: 'APPOINTMENT_UPDATE',
        title: useHomeRecognition
          ? `Priority Home-Doctor Request Sent (${patient.recognition_code})`
          : `Appointment Request Submitted — Pending Admin Confirmation`,
        message: useHomeRecognition
          ? `Auto-recognized you as ${doctor.full_name}'s Home-Doctor patient and attached your longitudinal medical & care-ideology profile. Sent as Priority Home-Doctor Patient to Hospital Administration for slot confirmation.`
          : `Your request to see ${doctor.full_name} (${doctor.department}) on ${new Date(
              scheduled_at
            ).toLocaleString()} has been sent to the Hospital Administrator for confirmation.`,
        relatedEntityType: 'CONSULTATION',
        relatedEntityId: apptId,
      });

      return NextResponse.json(
        {
          ok: true,
          id: apptId,
          status: 'PENDING_ADMIN_APPROVAL',
          is_home_doctor_general_case: useHomeRecognition ? 1 : 0,
        },
        { status: 201 }
      );
    }

    // 3. Patient Marks Today's Dose as Taken
    if (action === 'LOG_DOSE') {
      const prescription_item_id = Number(body.prescription_item_id);
      const slot = String(body.slot || 'MORNING') as DoseSlot;

      const ownsItem = db
        .prepare(
          `SELECT pi.id
           FROM prescription_items pi
           JOIN prescriptions r ON r.id = pi.prescription_id
           WHERE pi.id = ? AND r.patient_id = ?`
        )
        .get(prescription_item_id, patient.id);

      if (!ownsItem) {
        return NextResponse.json(
          { error: 'Unauthorized medication item.' },
          { status: 403 }
        );
      }

      const todayStr = new Date().toISOString().split('T')[0];
      db.prepare(
        `INSERT INTO dose_intake_logs (patient_id, prescription_item_id, dose_date, slot, status)
         VALUES (?, ?, ?, ?, 'TAKEN')
         ON CONFLICT(patient_id, prescription_item_id, dose_date, slot)
         DO UPDATE SET status = 'TAKEN', taken_at = datetime('now')`
      ).run(patient.id, prescription_item_id, todayStr, slot);

      return NextResponse.json({ ok: true });
    }

    // 4. Dispatch Dosage Reminder to Phone & Email
    if (action === 'SEND_DOSAGE_REMINDER') {
      const activeItems = db
        .prepare(
          `SELECT m.name, m.strength, pi.dosage_instruction
           FROM prescription_items pi
           JOIN prescriptions r ON r.id = pi.prescription_id
           JOIN medicines m ON m.id = pi.medicine_id
           WHERE r.patient_id = ? AND r.status != 'CANCELLED'`
        )
        .all(patient.id) as Array<{
        name: string;
        strength: string;
        dosage_instruction: string;
      }>;

      if (activeItems.length === 0) {
        return NextResponse.json(
          { error: 'No active prescribed medications found to remind.' },
          { status: 400 }
        );
      }

      const summary = activeItems
        .map((i) => `${i.name} ${i.strength} (${i.dosage_instruction})`)
        .join('; ');

      await dispatchPatientNotification(db, {
        patientId: patient.id,
        category: 'DOSAGE_REMINDER',
        title: `Medication Dosage Reminder Sent to Phone & Email`,
        message: `Please take your prescribed doses on time: ${summary}.`,
        relatedEntityType: 'PATIENT',
        relatedEntityId: patient.id,
      });

      return NextResponse.json({ ok: true });
    }

    // 5. Subscribe to Pharmacy Restock Alert
    if (action === 'SUBSCRIBE_RESTOCK') {
      const medicine_id = Number(body.medicine_id);
      const prescription_id = body.prescription_id
        ? Number(body.prescription_id)
        : null;

      const hasRx = db
        .prepare(
          `SELECT pi.id, m.name, m.strength
           FROM prescription_items pi
           JOIN prescriptions r ON r.id = pi.prescription_id
           JOIN medicines m ON m.id = pi.medicine_id
           WHERE r.patient_id = ? AND pi.medicine_id = ?
           LIMIT 1`
        )
        .get(patient.id, medicine_id) as
        | { id: number; name: string; strength: string }
        | undefined;

      if (!hasRx) {
        return NextResponse.json(
          {
            error:
              'Restock alerts can only be enabled for your prescribed medicines.',
          },
          { status: 403 }
        );
      }

      const existing = db
        .prepare(
          `SELECT id FROM stock_alert_subscriptions
           WHERE patient_id = ? AND medicine_id = ? AND status = 'WAITING'`
        )
        .get(patient.id, medicine_id);

      if (!existing) {
        db.prepare(
          `INSERT INTO stock_alert_subscriptions (patient_id, medicine_id, prescription_id, status)
           VALUES (?, ?, ?, 'WAITING')`
        ).run(patient.id, medicine_id, prescription_id);
      }

      return NextResponse.json({
        ok: true,
        message: `Restock alert enabled for ${hasRx.name} (${hasRx.strength}). We will SMS & Email you when pharmacy stock arrives.`,
      });
    }

    // 6. Mark Notifications Read
    if (action === 'MARK_NOTIFICATIONS_READ') {
      db.prepare(
        'UPDATE notifications SET is_read = 1 WHERE patient_id = ?'
      ).run(patient.id);
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json(
      { error: 'Unsupported patient portal action.' },
      { status: 400 }
    );
  } catch (err) {
    console.error('Patient portal POST error:', err);
    return NextResponse.json(
      { error: 'Failed to complete request.' },
      { status: 500 }
    );
  }
}
