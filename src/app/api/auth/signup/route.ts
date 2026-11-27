import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { hashPassword } from '@/lib/password';
import { AUTH_COOKIE_NAME, signSessionToken } from '@/lib/jwt';
import type { AuthUser, UserRole } from '@/lib/types';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const full_name = String(body.full_name || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const role = body.role as UserRole;
    const department = String(
      body.department ||
        (role === 'DOCTOR' ? 'General Medicine' : 'Central Hospital Pharmacy')
    ).trim();
    const sub_role = String(
      body.sub_role ||
        (role === 'DOCTOR' ? 'Attending Physician' : 'Inventory Pharmacist')
    ).trim();
    const license_or_staff_id = String(body.license_or_staff_id || '').trim();

    if (!full_name || !email || !password) {
      return NextResponse.json(
        { error: 'Full name, email, and password are required.' },
        { status: 400 }
      );
    }

    if (!email.includes('@')) {
      return NextResponse.json(
        { error: 'Please enter a valid hospital email address.' },
        { status: 400 }
      );
    }

    if (password.length < 6) {
      return NextResponse.json(
        { error: 'Password must be at least 6 characters long.' },
        { status: 400 }
      );
    }

    if (role !== 'DOCTOR' && role !== 'PHARMACY_ADMIN') {
      return NextResponse.json(
        { error: 'Invalid role. Must be DOCTOR or PHARMACY_ADMIN.' },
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

    const passwordHash = await hashPassword(password);
    const result = db
      .prepare(
        `INSERT INTO users (full_name, email, password_hash, role, department, sub_role, license_or_staff_id)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        full_name,
        email,
        passwordHash,
        role,
        department,
        sub_role,
        license_or_staff_id || (role === 'DOCTOR' ? 'MCI-REG-NEW' : 'PCI-ADM-NEW')
      );

    const user: AuthUser = {
      id: Number(result.lastInsertRowid),
      full_name,
      email,
      role,
      department,
      sub_role,
      license_or_staff_id:
        license_or_staff_id || (role === 'DOCTOR' ? 'MCI-REG-NEW' : 'PCI-ADM-NEW'),
    };

    const token = await signSessionToken(user);
    const res = NextResponse.json({ user }, { status: 201 });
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
