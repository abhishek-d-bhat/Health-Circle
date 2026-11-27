import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { requireRole } from '@/lib/session';

export async function GET(req: NextRequest) {
  const auth = await requireRole(['DOCTOR', 'PHARMACY_ADMIN']);
  if ('error' in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const q = req.nextUrl.searchParams.get('q')?.trim() || '';
  const db = getDb();

  const rows = q
    ? db
        .prepare(
          `SELECT p.*, u.full_name AS primary_doctor_name
           FROM patients p
           LEFT JOIN users u ON u.id = p.primary_doctor_id
           WHERE p.full_name LIKE ? OR p.mrn LIKE ? OR p.phone LIKE ? OR p.chronic_conditions LIKE ?
           ORDER BY p.id DESC`
        )
        .all(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`)
    : db
        .prepare(
          `SELECT p.*, u.full_name AS primary_doctor_name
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
    const email = String(body.email || '').trim();
    const address = String(body.address || '').trim();
    const allergies = String(body.allergies || 'None known').trim() || 'None known';
    const chronic_conditions = String(body.chronic_conditions || 'None').trim() || 'None';

    if (!full_name || !date_of_birth || !phone) {
      return NextResponse.json(
        { error: 'Patient name, date of birth, and phone number are required.' },
        { status: 400 }
      );
    }

    const db = getDb();
    const maxRow = db
      .prepare('SELECT COALESCE(MAX(id), 0) AS max_id FROM patients')
      .get() as { max_id: number | bigint };
    const nextNum = 1001 + Number(maxRow.max_id);
    const mrn = `HC-2026-${nextNum}`;

    const result = db
      .prepare(
        `INSERT INTO patients (mrn, full_name, date_of_birth, gender, blood_group, phone, email, address, allergies, chronic_conditions, primary_doctor_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        mrn,
        full_name,
        date_of_birth,
        gender,
        blood_group,
        phone,
        email,
        address,
        allergies,
        chronic_conditions,
        auth.user.id
      );

    const patient = db
      .prepare(
        `SELECT p.*, u.full_name AS primary_doctor_name
         FROM patients p
         LEFT JOIN users u ON u.id = p.primary_doctor_id
         WHERE p.id = ?`
      )
      .get(Number(result.lastInsertRowid));

    return NextResponse.json({ patient }, { status: 201 });
  } catch (err) {
    console.error('Create patient error:', err);
    return NextResponse.json(
      { error: 'Failed to register patient.' },
      { status: 500 }
    );
  }
}
