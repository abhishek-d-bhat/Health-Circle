import { NextRequest, NextResponse } from 'next/server';
import { AUTH_COOKIE_NAME, verifySessionToken } from './lib/jwt';

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const token = req.cookies.get(AUTH_COOKIE_NAME)?.value;
  const user = token ? await verifySessionToken(token) : null;

  const isDoctorRoute = pathname.startsWith('/doctor');
  const isAdminRoute = pathname.startsWith('/admin');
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
      url.pathname = '/admin';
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
      url.pathname = '/doctor';
      return NextResponse.redirect(url);
    }
  }

  if (isAuthPage && user) {
    const url = req.nextUrl.clone();
    url.pathname = user.role === 'DOCTOR' ? '/doctor' : '/admin';
    url.search = '';
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/doctor/:path*', '/admin/:path*', '/login', '/signup'],
};
