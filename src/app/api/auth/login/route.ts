import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { verifyPassword } from '@/lib/password';
import { AUTH_COOKIE_NAME, signSessionToken } from '@/lib/jwt';
import type { AuthUser, UserRole } from '@/lib/types';

interface DbUserRow {
  id: number;
  full_name: string;
  email: string;
  password_hash: string;
  role: UserRole;
  department: string;
  sub_role: string;
  license_or_staff_id: string;
}

function portalName(role: UserRole): string {
  if (role === 'DOCTOR') return 'Doctor Clinical Portal';
  if (role === 'PHARMACY_ADMIN') return 'Pharmacy & Supply Chain Admin Portal';
  return 'Patient Care Portal';
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const expectedRole = body.expected_role as UserRole | undefined;

    if (!email || !password) {
      return NextResponse.json(
        { error: 'Email and password are required.' },
        { status: 400 }
      );
    }

    const db = getDb();
    const row = db
      .prepare(
        `SELECT id, full_name, email, password_hash, role, department, sub_role, license_or_staff_id
         FROM users WHERE email = ?`
      )
      .get(email) as DbUserRow | undefined;

    if (!row) {
      return NextResponse.json(
        { error: 'Invalid email or password.' },
        { status: 401 }
      );
    }

    const valid = await verifyPassword(password, row.password_hash);
    if (!valid) {
      return NextResponse.json(
        { error: 'Invalid email or password.' },
        { status: 401 }
      );
    }

    if (expectedRole && row.role !== expectedRole) {
      return NextResponse.json(
        {
          error: `This account belongs to the ${portalName(
            row.role
          )}. Please switch portal tabs above to sign in.`,
        },
        { status: 403 }
      );
    }

    const user: AuthUser = {
      id: Number(row.id),
      full_name: row.full_name,
      email: row.email,
      role: row.role,
      department: row.department,
      sub_role: row.sub_role,
      license_or_staff_id: row.license_or_staff_id,
    };

    const token = await signSessionToken(user);
    const res = NextResponse.json({ user });
    res.cookies.set(AUTH_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 7,
    });
    return res;
  } catch (err) {
    console.error('Login error:', err);
    return NextResponse.json(
      { error: 'Failed to authenticate.' },
      { status: 500 }
    );
  }
}
