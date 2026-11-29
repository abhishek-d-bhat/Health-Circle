import { NextRequest, NextResponse } from 'next/server';
import { getDb, withTransaction } from '@/lib/db';
import { hashPassword } from '@/lib/password';
import { AUTH_COOKIE_NAME, signSessionToken } from '@/lib/jwt';
import { dispatchPatientNotification } from '@/lib/notifications';
import type { AuthUser, UserRole } from '@/lib/types';

export async function GET() {
  const db = getDb();
  const doctors = db
    .prepare(
      `SELECT id, full_name, department, sub_role
       FROM users
       WHERE role = 'DOCTOR'
       ORDER BY full_name ASC`
    )
    .all();
  return NextResponse.json({ doctors });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const full_name = String(body.full_name || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const role = body.role as UserRole;
    const phone = String(body.phone || '').trim();

    if (!full_name || !email || !password) {
      return NextResponse.json(
        { error: 'Full name, email, and password are required.' },
        { status: 400 }
      );
    }

    if (!email.includes('@')) {
      return NextResponse.json(
        { error: 'Please enter a valid email address.' },
        { status: 400 }
      );
    }

    if (password.length < 6) {
      return NextResponse.json(
        { error: 'Password must be at least 6 characters long.' },
        { status: 400 }
      );
    }

    if (!['DOCTOR', 'PHARMACY_ADMIN', 'PATIENT'].includes(role)) {
      return NextResponse.json(
        { error: 'Invalid portal role.' },
        { status: 400 }
      );
    }

    if (role === 'PATIENT' && !phone) {
      return NextResponse.json(
        {
          error:
            'Phone number is required for Patient accounts to receive SMS notifications.',
        },
        { status: 400 }
      );
    }

    const db = getDb();
    const existing = db
      .prepare('SELECT id FROM users WHERE email = ?')
      .get(email);

    if (existing) {
      return NextResponse.json(
        { error: 'An account with this email already exists.' },
        { status: 409 }
      );
    }

    const department =
      role === 'PATIENT'
        ? 'Outpatient Care'
        : String(
            body.department ||
              (role === 'DOCTOR'
                ? 'General Medicine'
                : 'Central Hospital Pharmacy')
          ).trim();

    const sub_role =
      role === 'PATIENT'
        ? 'Registered Patient'
        : String(
            body.sub_role ||
              (role === 'DOCTOR'
                ? 'Attending Physician'
                : 'Inventory Pharmacist')
          ).trim();

    const passwordHash = await hashPassword(password);

    const created = withTransaction(db, () => {
      let licenseOrMrn = String(body.license_or_staff_id || '').trim();
      let linkedPatientId: number | null = null;

      if (role === 'PATIENT') {
        // Check if doctor already created a patient record with this email or phone
        const existingPat = db
          .prepare(
            'SELECT id, mrn FROM patients WHERE LOWER(email) = ? OR phone = ?'
          )
          .get(email, phone) as { id: number; mrn: string } | undefined;

        if (existingPat) {
          licenseOrMrn = existingPat.mrn;
          linkedPatientId = Number(existingPat.id);
        } else {
          const maxRow = db
            .prepare('SELECT COALESCE(MAX(id), 0) AS max_id FROM patients')
            .get() as { max_id: number | bigint };
          licenseOrMrn = `HC-2026-${1001 + Number(maxRow.max_id)}`;
        }
      } else if (!licenseOrMrn) {
        licenseOrMrn = role === 'DOCTOR' ? 'MCI-REG-NEW' : 'PCI-ADM-NEW';
      }

      const userRes = db
        .prepare(
          `INSERT INTO users (full_name, email, password_hash, role, department, sub_role, license_or_staff_id, phone)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          full_name,
          email,
          passwordHash,
          role,
          department,
          sub_role,
          licenseOrMrn,
          phone
        );

      const newUserId = Number(userRes.lastInsertRowid);

      if (role === 'PATIENT') {
        const primaryDoc = body.primary_doctor_id
          ? Number(body.primary_doctor_id)
          : ((
              db
                .prepare("SELECT id FROM users WHERE role = 'DOCTOR' LIMIT 1")
                .get() as { id: number } | undefined
            )?.id ?? null);

        if (linkedPatientId) {
          db.prepare(
            `UPDATE patients
             SET user_id = ?, email = ?, phone = ?, primary_doctor_id = COALESCE(primary_doctor_id, ?)
             WHERE id = ?`
          ).run(newUserId, email, phone, primaryDoc, linkedPatientId);
        } else {
          const pRes = db
            .prepare(
              `INSERT INTO patients
               (user_id, mrn, full_name, date_of_birth, gender, blood_group, phone, email, address, allergies, chronic_conditions, primary_doctor_id)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
            )
            .run(
              newUserId,
              licenseOrMrn,
              full_name,
              String(body.date_of_birth || '1990-01-01'),
              String(body.gender || 'Female'),
              String(body.blood_group || 'O+'),
              phone,
              email,
              String(body.address || '').trim(),
              String(body.allergies || 'None known').trim() || 'None known',
              String(body.chronic_conditions || 'None').trim() || 'None',
              primaryDoc
            );
          linkedPatientId = Number(pRes.lastInsertRowid);
        }
      }

      return {
        user: {
          id: newUserId,
          full_name,
          email,
          role,
          department,
          sub_role,
          license_or_staff_id: licenseOrMrn,
        } satisfies AuthUser,
        linkedPatientId,
      };
    });

    if (created.linkedPatientId) {
      await dispatchPatientNotification(db, {
        patientId: created.linkedPatientId,
        category: 'APPOINTMENT_UPDATE',
        title: `Welcome to Health-Circle Patient Portal (${created.user.license_or_staff_id})`,
        message: `Your Patient Care Continuity account is active. SMS & Email alerts are enabled on ${phone} and ${email} for medication dosages, pharmacy restocks, and appointment confirmations.`,
        relatedEntityType: 'PATIENT',
        relatedEntityId: created.linkedPatientId,
      });
    }

    const token = await signSessionToken(created.user);
    const res = NextResponse.json({ user: created.user }, { status: 201 });
    res.cookies.set(AUTH_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 7,
    });
    return res;
  } catch (err) {
    console.error('Signup error:', err);
    return NextResponse.json(
      { error: 'Failed to create account.' },
      { status: 500 }
    );
  }
}
