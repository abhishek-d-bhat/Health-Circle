import { NextRequest, NextResponse } from 'next/server';
import { AUTH_COOKIE_NAME, verifySessionToken } from './lib/jwt';
import type { UserRole } from './lib/types';

function homePathForRole(role: UserRole): string {
  if (role === 'DOCTOR') return '/doctor';
  if (role === 'PHARMACY_ADMIN') return '/admin';
  return '/patient';
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const token = req.cookies.get(AUTH_COOKIE_NAME)?.value;
  const user = token ? await verifySessionToken(token) : null;

  const isDoctorRoute = pathname.startsWith('/doctor');
  const isAdminRoute = pathname.startsWith('/admin');
  const isPatientRoute = pathname.startsWith('/patient');
  const isAuthPage = pathname === '/login' || pathname === '/signup';

  if (isDoctorRoute) {
    if (!user) {
      const url = req.nextUrl.clone();
      url.pathname = '/login';
      url.searchParams.set('role', 'DOCTOR');
      return NextResponse.redirect(url);
    }
    if (user.role !== 'DOCTOR') {
      const url = req.nextUrl.clone();
      url.pathname = homePathForRole(user.role);
      return NextResponse.redirect(url);
    }
  }

  if (isAdminRoute) {
    if (!user) {
      const url = req.nextUrl.clone();
      url.pathname = '/login';
      url.searchParams.set('role', 'PHARMACY_ADMIN');
      return NextResponse.redirect(url);
    }
    if (user.role !== 'PHARMACY_ADMIN') {
      const url = req.nextUrl.clone();
      url.pathname = homePathForRole(user.role);
      return NextResponse.redirect(url);
    }
  }

  if (isPatientRoute) {
    if (!user) {
      const url = req.nextUrl.clone();
      url.pathname = '/login';
      url.searchParams.set('role', 'PATIENT');
      return NextResponse.redirect(url);
    }
    if (user.role !== 'PATIENT') {
      const url = req.nextUrl.clone();
      url.pathname = homePathForRole(user.role);
      return NextResponse.redirect(url);
    }
  }

  if (isAuthPage && user) {
    const url = req.nextUrl.clone();
    url.pathname = homePathForRole(user.role);
    url.search = '';
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/doctor/:path*',
    '/admin/:path*',
    '/patient/:path*',
    '/login',
    '/signup',
  ],
};
