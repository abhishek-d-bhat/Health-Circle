import { NextRequest, NextResponse } from 'next/server';
import { getDb, withTransaction } from '@/lib/db';
import { requireRole } from '@/lib/session';
import { dispatchPatientNotification } from '@/lib/notifications';

export async function GET(req: NextRequest) {
  const auth = await requireRole(['DOCTOR', 'PHARMACY_ADMIN']);
  if ('error' in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const q = req.nextUrl.searchParams.get('q')?.trim() || '';
  const db = getDb();

  // STRICT ISOLATION: Each Doctor ONLY sees patients assigned to them!
  if (auth.user.role === 'DOCTOR') {
    const rows = q
      ? db
          .prepare(
            `SELECT p.*, u.full_name AS primary_doctor_name, u.department AS primary_doctor_department
             FROM patients p
             LEFT JOIN users u ON u.id = p.primary_doctor_id
             WHERE p.primary_doctor_id = ?
               AND (
                 p.full_name LIKE ? OR p.mrn LIKE ? OR p.phone LIKE ? OR p.email LIKE ?
                 OR p.chronic_conditions LIKE ? OR p.medical_history LIKE ?
                 OR p.behavior_patterns LIKE ? OR p.care_ideologies LIKE ?
               )
             ORDER BY p.id DESC`
          )
          .all(
            auth.user.id,
            `%${q}%`,
            `%${q}%`,
            `%${q}%`,
            `%${q}%`,
            `%${q}%`,
            `%${q}%`,
            `%${q}%`,
            `%${q}%`
          )
      : db
          .prepare(
            `SELECT p.*, u.full_name AS primary_doctor_name, u.department AS primary_doctor_department
             FROM patients p
             LEFT JOIN users u ON u.id = p.primary_doctor_id
             WHERE p.primary_doctor_id = ?
             ORDER BY p.id DESC`
          )
          .all(auth.user.id);

    return NextResponse.json({ patients: rows });
  }

  const rows = q
    ? db
        .prepare(
          `SELECT p.*, u.full_name AS primary_doctor_name, u.department AS primary_doctor_department
           FROM patients p
           LEFT JOIN users u ON u.id = p.primary_doctor_id
           WHERE p.full_name LIKE ? OR p.mrn LIKE ? OR p.phone LIKE ? OR p.chronic_conditions LIKE ?
           ORDER BY p.id DESC`
        )
        .all(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`)
    : db
        .prepare(
          `SELECT p.*, u.full_name AS primary_doctor_name, u.department AS primary_doctor_department
           FROM patients p
           LEFT JOIN users u ON u.id = p.primary_doctor_id
           ORDER BY p.id DESC`
        )
        .all();

  return NextResponse.json({ patients: rows });
}

export async function POST(req: NextRequest) {
  const auth = await requireRole(['DOCTOR']);
  if ('error' in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = await req.json();
    const full_name = String(body.full_name || '').trim();
    const date_of_birth = String(body.date_of_birth || '').trim();
    const gender = String(body.gender || 'Female').trim();
    const blood_group = String(body.blood_group || 'O+').trim();
    const phone = String(body.phone || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const address = String(body.address || '').trim();
    const emergency_contact = String(body.emergency_contact || '').trim();
    const allergies =
      String(body.allergies || 'None known').trim() || 'None known';
    const chronic_conditions =
      String(body.chronic_conditions || 'None').trim() || 'None';
    const medical_history = String(body.medical_history || '').trim();
    const prior_appointment_history = String(
      body.prior_appointment_history || ''
    ).trim();
    const behavior_patterns = String(body.behavior_patterns || '').trim();
    const care_ideologies = String(body.care_ideologies || '').trim();
    const general_case_notes = String(body.general_case_notes || '').trim();
    const home_doctor_auto_recognize =
      body.home_doctor_auto_recognize === false ? 0 : 1;

    if (!full_name || !date_of_birth || !phone) {
      return NextResponse.json(
        {
          error:
            'Patient full name, date of birth, and phone number are required.',
        },
        { status: 400 }
      );
    }

    const db = getDb();

    const createdId = withTransaction(db, () => {
      const maxRow = db
        .prepare('SELECT COALESCE(MAX(id), 0) AS max_id FROM patients')
        .get() as { max_id: number | bigint };
      const nextNum = 1001 + Number(maxRow.max_id);
      const mrn = `HC-2026-${nextNum}`;

      const docSurname =
        auth.user.full_name
          .replace(/^Dr\.?\s*/i, '')
          .trim()
          .split(/\s+/)
          .pop()
          ?.toUpperCase()
          .slice(0, 6) || 'DOC';
      const recognition_code = `HD-${docSurname}-${nextNum}`;

      // Auto-link if a PATIENT user account already registered with same email or phone
      const existingUser = db
        .prepare(
          "SELECT id FROM users WHERE role = 'PATIENT' AND (LOWER(email) = ? OR (phone != '' AND phone = ?)) LIMIT 1"
        )
        .get(email || '__none__', phone) as { id: number } | undefined;

      const res = db
        .prepare(
          `INSERT INTO patients
           (user_id, mrn, full_name, date_of_birth, gender, blood_group, phone, email, address, emergency_contact,
            allergies, chronic_conditions, medical_history, prior_appointment_history,
            behavior_patterns, care_ideologies, general_case_notes, home_doctor_auto_recognize, recognition_code, primary_doctor_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          existingUser ? Number(existingUser.id) : null,
          mrn,
          full_name,
          date_of_birth,
          gender,
          blood_group,
          phone,
          email,
          address,
          emergency_contact,
          allergies,
          chronic_conditions,
          medical_history,
          prior_appointment_history,
          behavior_patterns,
          care_ideologies,
          general_case_notes,
          home_doctor_auto_recognize,
          recognition_code,
          auth.user.id
        );

      return Number(res.lastInsertRowid);
    });

    const patient = db
      .prepare(
        `SELECT p.*, u.full_name AS primary_doctor_name, u.department AS primary_doctor_department
         FROM patients p
         LEFT JOIN users u ON u.id = p.primary_doctor_id
         WHERE p.id = ?`
      )
      .get(createdId) as Record<string, unknown>;

    await dispatchPatientNotification(db, {
      patientId: createdId,
      category: 'APPOINTMENT_UPDATE',
      title: `Added to ${auth.user.full_name}'s Home-Doctor Panel (${patient.recognition_code})`,
      message: `${auth.user.full_name} (${auth.user.department}) registered your longitudinal medical & family-doctor care profile (MRN ${patient.mrn}). Home Doctor Auto-Recognition is active on ${phone}${
        email ? ` and ${email}` : ''
      }.`,
      relatedEntityType: 'PATIENT',
      relatedEntityId: createdId,
    });

    return NextResponse.json({ patient }, { status: 201 });
  } catch (err) {
    console.error('Create patient error:', err);
    return NextResponse.json(
      { error: 'Failed to register patient into your panel.' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await requireRole(['DOCTOR']);
  if ('error' in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = await req.json();
    const id = Number(body.id);
    if (!id) {
      return NextResponse.json(
        { error: 'Patient ID is required.' },
        { status: 400 }
      );
    }

    const db = getDb();
    // STRICT ISOLATION: Verify this patient belongs to this Doctor!
    const existing = db
      .prepare(
        'SELECT * FROM patients WHERE id = ? AND primary_doctor_id = ?'
      )
      .get(id, auth.user.id) as Record<string, unknown> | undefined;

    if (!existing) {
      return NextResponse.json(
        {
          error:
            'Access denied: You can only view and update patients assigned to your own panel.',
        },
        { status: 403 }
      );
    }

    const phone = String(body.phone ?? existing.phone).trim();
    const email = String(body.email ?? existing.email)
      .trim()
      .toLowerCase();
    const address = String(body.address ?? existing.address).trim();
    const emergency_contact = String(
      body.emergency_contact ?? existing.emergency_contact
    ).trim();
    const allergies = String(body.allergies ?? existing.allergies).trim();
    const chronic_conditions = String(
      body.chronic_conditions ?? existing.chronic_conditions
    ).trim();
    const medical_history = String(
      body.medical_history ?? existing.medical_history
    ).trim();
    const prior_appointment_history = String(
      body.prior_appointment_history ?? existing.prior_appointment_history
    ).trim();
    const behavior_patterns = String(
      body.behavior_patterns ?? existing.behavior_patterns
    ).trim();
    const care_ideologies = String(
      body.care_ideologies ?? existing.care_ideologies
    ).trim();
    const general_case_notes = String(
      body.general_case_notes ?? existing.general_case_notes
    ).trim();

    db.prepare(
      `UPDATE patients
       SET phone = ?, email = ?, address = ?, emergency_contact = ?,
           allergies = ?, chronic_conditions = ?, medical_history = ?,
           prior_appointment_history = ?, behavior_patterns = ?,
           care_ideologies = ?, general_case_notes = ?
       WHERE id = ? AND primary_doctor_id = ?`
    ).run(
      phone,
      email,
      address,
      emergency_contact,
      allergies,
      chronic_conditions,
      medical_history,
      prior_appointment_history,
      behavior_patterns,
      care_ideologies,
      general_case_notes,
      id,
      auth.user.id
    );

    const updated = db
      .prepare(
        `SELECT p.*, u.full_name AS primary_doctor_name, u.department AS primary_doctor_department
         FROM patients p
         LEFT JOIN users u ON u.id = p.primary_doctor_id
         WHERE p.id = ?`
      )
      .get(id);

    return NextResponse.json({ patient: updated });
  } catch (err) {
    console.error('Update patient dossier error:', err);
    return NextResponse.json(
      { error: 'Failed to update patient profile.' },
      { status: 500 }
    );
  }
}
