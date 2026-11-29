import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { requireRole } from '@/lib/session';
import { dispatchPatientNotification } from '@/lib/notifications';

export async function GET() {
  const auth = await requireRole(['PHARMACY_ADMIN']);
  if ('error' in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const db = getDb();

  // Priority Home-Doctor Auto-Recognized pending requests surface right at the top!
  const appointments = db
    .prepare(
      `SELECT
         c.*,
         p.full_name AS patient_name,
         p.mrn AS patient_mrn,
         p.phone AS patient_phone,
         p.email AS patient_email,
         p.recognition_code AS patient_recognition_code,
         d.full_name AS doctor_name,
         d.department AS doctor_department,
         adm.full_name AS admin_approved_by_name
       FROM consultations c
       JOIN patients p ON p.id = c.patient_id
       JOIN users d ON d.id = c.doctor_id
       LEFT JOIN users adm ON adm.id = c.admin_approved_by
       ORDER BY
         CASE WHEN c.status = 'PENDING_ADMIN_APPROVAL' THEN 0 ELSE 1 END ASC,
         c.is_home_doctor_general_case DESC,
         c.scheduled_at DESC`
    )
    .all();

  const notificationsLog = db
    .prepare(
      `SELECT
         n.*,
         p.full_name AS patient_name,
         p.mrn AS patient_mrn
       FROM notifications n
       JOIN patients p ON p.id = n.patient_id
       ORDER BY n.id DESC
       LIMIT 40`
    )
    .all();

  return NextResponse.json({ appointments, notificationsLog });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireRole(['PHARMACY_ADMIN']);
  if ('error' in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = await req.json();
    const id = Number(body.id);
    const decision = String(body.decision || '');
    const admin_notes = String(body.admin_notes || '').trim();
    const override_scheduled_at = body.scheduled_at
      ? new Date(String(body.scheduled_at)).toISOString()
      : null;

    if (!id || !['CONFIRM', 'REJECT'].includes(decision)) {
      return NextResponse.json(
        {
          error:
            'Appointment ID and valid decision (CONFIRM or REJECT) are required.',
        },
        { status: 400 }
      );
    }

    const db = getDb();
    const existing = db
      .prepare(
        `SELECT
           c.*,
           d.full_name AS doctor_name,
           d.department AS doctor_department
         FROM consultations c
         JOIN users d ON d.id = c.doctor_id
         WHERE c.id = ?`
      )
      .get(id) as
      | {
          id: number;
          patient_id: number;
          scheduled_at: string;
          is_home_doctor_general_case: number;
          doctor_name: string;
          doctor_department: string;
          status: string;
        }
      | undefined;

    if (!existing) {
      return NextResponse.json(
        { error: 'Appointment request not found.' },
        { status: 404 }
      );
    }

    const finalScheduledAt = override_scheduled_at || existing.scheduled_at;
    const nextStatus = decision === 'CONFIRM' ? 'SCHEDULED' : 'REJECTED';

    db.prepare(
      `UPDATE consultations
       SET status = ?,
           scheduled_at = ?,
           admin_approved_by = ?,
           admin_confirmed_at = datetime('now'),
           admin_notes = ?
       WHERE id = ?`
    ).run(
      nextStatus,
      finalScheduledAt,
      auth.user.id,
      admin_notes ||
        (decision === 'CONFIRM'
          ? `Confirmed by Administrator ${auth.user.full_name}${
              existing.is_home_doctor_general_case
                ? ' (Priority Home-Doctor Patient)'
                : ''
            }.`
          : `Declined by Administrator ${auth.user.full_name} — please pick an alternate slot.`),
      id
    );

    const formattedSlot = new Date(finalScheduledAt).toLocaleString([], {
      dateStyle: 'medium',
      timeStyle: 'short',
    });

    if (decision === 'CONFIRM') {
      await dispatchPatientNotification(db, {
        patientId: Number(existing.patient_id),
        category: 'APPOINTMENT_UPDATE',
        title: `Appointment Confirmed with ${existing.doctor_name}`,
        message: `Your${
          existing.is_home_doctor_general_case ? ' Home-Doctor' : ''
        } appointment with ${existing.doctor_name} (${
          existing.doctor_department
        }) is officially CONFIRMED for ${formattedSlot}.${
          admin_notes ? ` Admin Note: ${admin_notes}` : ''
        }`,
        relatedEntityType: 'CONSULTATION',
        relatedEntityId: id,
      });
    } else {
      await dispatchPatientNotification(db, {
        patientId: Number(existing.patient_id),
        category: 'APPOINTMENT_UPDATE',
        title: `Appointment Request Update (${existing.doctor_name})`,
        message: `Your requested slot (${formattedSlot}) could not be confirmed.${
          admin_notes
            ? ` Reason: ${admin_notes}`
            : ' Please request another available time in your Patient Portal.'
        }`,
        relatedEntityType: 'CONSULTATION',
        relatedEntityId: id,
      });
    }

    return NextResponse.json({ ok: true, status: nextStatus });
  } catch (err) {
    console.error('Admin appointment confirmation error:', err);
    return NextResponse.json(
      { error: 'Failed to process appointment confirmation.' },
      { status: 500 }
    );
  }
}
