import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { requireRole } from '@/lib/session';

export async function GET() {
  const auth = await requireRole(['DOCTOR']);
  if ('error' in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const db = getDb();
  // STRICT ISOLATION: Each Doctor ONLY sees confirmed consultations for their own patients!
  const consultations = db
    .prepare(
      `SELECT
         c.*,
         p.full_name AS patient_name,
         p.mrn AS patient_mrn,
         p.behavior_patterns AS patient_behavior_patterns,
         p.care_ideologies AS patient_care_ideologies,
         u.full_name AS doctor_name
       FROM consultations c
       JOIN patients p ON p.id = c.patient_id
       JOIN users u ON u.id = c.doctor_id
       WHERE c.doctor_id = ?
         AND c.status NOT IN ('PENDING_ADMIN_APPROVAL', 'REJECTED')
       ORDER BY c.scheduled_at DESC, c.id DESC`
    )
    .all(auth.user.id);

  return NextResponse.json({ consultations });
}

export async function POST(req: NextRequest) {
  const auth = await requireRole(['DOCTOR']);
  if ('error' in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = await req.json();
    const patient_id = Number(body.patient_id);
    const scheduled_at = String(body.scheduled_at || new Date().toISOString());
    const visit_type = String(body.visit_type || 'Outpatient Consultation');
    const status = String(body.status || 'SCHEDULED');
    const chief_complaint = String(body.chief_complaint || '').trim();
    const diagnosis = String(body.diagnosis || '').trim();
    const vitals_bp = String(body.vitals_bp || '').trim();
    const vitals_hr = body.vitals_hr ? Number(body.vitals_hr) : null;
    const vitals_temp = body.vitals_temp ? Number(body.vitals_temp) : null;
    const clinical_notes = String(body.clinical_notes || '').trim();
    const next_followup_date = body.next_followup_date
      ? String(body.next_followup_date)
      : null;

    if (!patient_id || !chief_complaint) {
      return NextResponse.json(
        { error: 'Patient and chief complaint are required.' },
        { status: 400 }
      );
    }

    const db = getDb();
    // STRICT ISOLATION: Verify patient belongs to this Doctor!
    const ownsPatient = db
      .prepare(
        'SELECT id FROM patients WHERE id = ? AND primary_doctor_id = ?'
      )
      .get(patient_id, auth.user.id);

    if (!ownsPatient) {
      return NextResponse.json(
        {
          error:
            'Access denied: You can only schedule or log consultations for patients assigned to you.',
        },
        { status: 403 }
      );
    }

    const result = db
      .prepare(
        `INSERT INTO consultations
         (patient_id, doctor_id, scheduled_at, visit_type, status, booked_by_role, chief_complaint, diagnosis, vitals_bp, vitals_hr, vitals_temp, clinical_notes, next_followup_date)
         VALUES (?, ?, ?, ?, ?, 'DOCTOR', ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        patient_id,
        auth.user.id,
        scheduled_at,
        visit_type,
        status,
        chief_complaint,
        diagnosis,
        vitals_bp,
        vitals_hr,
        vitals_temp,
        clinical_notes,
        next_followup_date
      );

    const consultation = db
      .prepare(
        `SELECT c.*, p.full_name AS patient_name, p.mrn AS patient_mrn, u.full_name AS doctor_name
         FROM consultations c
         JOIN patients p ON p.id = c.patient_id
         JOIN users u ON u.id = c.doctor_id
         WHERE c.id = ?`
      )
      .get(Number(result.lastInsertRowid));

    return NextResponse.json({ consultation }, { status: 201 });
  } catch (err) {
    console.error('Create consultation error:', err);
    return NextResponse.json(
      { error: 'Failed to save consultation.' },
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
        { error: 'Consultation ID is required.' },
        { status: 400 }
      );
    }

    const db = getDb();
    const existing = db
      .prepare('SELECT * FROM consultations WHERE id = ? AND doctor_id = ?')
      .get(id, auth.user.id) as Record<string, unknown> | undefined;

    if (!existing) {
      return NextResponse.json(
        { error: 'Consultation not found in your panel.' },
        { status: 404 }
      );
    }

    const status = String(body.status ?? existing.status);
    const diagnosis = String(body.diagnosis ?? existing.diagnosis);
    const clinical_notes = String(
      body.clinical_notes ?? existing.clinical_notes
    );
    const vitals_bp = String(body.vitals_bp ?? existing.vitals_bp);
    const next_followup_date =
      body.next_followup_date !== undefined
        ? body.next_followup_date || null
        : (existing.next_followup_date as string | null);

    db.prepare(
      `UPDATE consultations
       SET status = ?, diagnosis = ?, clinical_notes = ?, vitals_bp = ?, next_followup_date = ?
       WHERE id = ? AND doctor_id = ?`
    ).run(
      status,
      diagnosis,
      clinical_notes,
      vitals_bp,
      next_followup_date,
      id,
      auth.user.id
    );

    const updated = db
      .prepare(
        `SELECT c.*, p.full_name AS patient_name, p.mrn AS patient_mrn, u.full_name AS doctor_name
         FROM consultations c
         JOIN patients p ON p.id = c.patient_id
         JOIN users u ON u.id = c.doctor_id
         WHERE c.id = ?`
      )
      .get(id);

    return NextResponse.json({ consultation: updated });
  } catch (err) {
    console.error('Update consultation error:', err);
    return NextResponse.json(
      { error: 'Failed to update consultation.' },
      { status: 500 }
    );
  }
}
