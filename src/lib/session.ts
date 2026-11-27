import { cookies } from 'next/headers';
import { AUTH_COOKIE_NAME, verifySessionToken } from './jwt';
import type { AuthUser, UserRole } from './types';

export async function getSessionUser(): Promise<AuthUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(AUTH_COOKIE_NAME)?.value;
  if (!token) return null;
  return verifySessionToken(token);
}

export async function requireRole(
  allowedRoles: UserRole[]
): Promise<{ user: AuthUser } | { error: string; status: number }> {
  const user = await getSessionUser();
  if (!user) {
    return { error: 'Authentication required. Please log in.', status: 401 };
  }
  if (!allowedRoles.includes(user.role)) {
    return {
      error: `Access denied. Required portal role: ${allowedRoles.join(' or ')}.`,
      status: 403,
    };
  }
  return { user };
}
