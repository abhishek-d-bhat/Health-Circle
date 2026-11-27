import type { AuthUser, UserRole } from './types';

export const AUTH_COOKIE_NAME = 'hc_session_token';

function getSecretBytes(): Uint8Array {
  const secret =
    process.env.JWT_SECRET ||
    'health-circle-hospital-continuity-secret-key-2026-dev';
  return new TextEncoder().encode(secret);
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(str: string): Uint8Array {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function getHmacKey(): Promise<CryptoKey> {
  const secretBytes = getSecretBytes();
  return crypto.subtle.importKey(
    'raw',
    secretBytes.buffer.slice(
      secretBytes.byteOffset,
      secretBytes.byteOffset + secretBytes.byteLength
    ) as ArrayBuffer,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

export async function signSessionToken(user: AuthUser): Promise<string> {
  const header = { alg: 'HS256', typ: 'JWT' };
  const nowSec = Math.floor(Date.now() / 1000);
  const payload = {
    sub: String(user.id),
    full_name: user.full_name,
    email: user.email,
    role: user.role,
    department: user.department,
    sub_role: user.sub_role,
    license_or_staff_id: user.license_or_staff_id,
    iat: nowSec,
    exp: nowSec + 60 * 60 * 24 * 7,
  };

  const encoder = new TextEncoder();
  const headerB64 = toBase64Url(encoder.encode(JSON.stringify(header)));
  const payloadB64 = toBase64Url(encoder.encode(JSON.stringify(payload)));
  const signingInput = `${headerB64}.${payloadB64}`;

  const key = await getHmacKey();
  const sigBuffer = await crypto.subtle.sign(
    'HMAC',
    key,
    encoder.encode(signingInput)
  );
  const sigB64 = toBase64Url(new Uint8Array(sigBuffer));

  return `${signingInput}.${sigB64}`;
}

export async function verifySessionToken(
  token: string
): Promise<AuthUser | null> {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [headerB64, payloadB64, sigB64] = parts;

    const key = await getHmacKey();
    const signingInput = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
    const sigBytes = fromBase64Url(sigB64);

    const valid = await crypto.subtle.verify(
      'HMAC',
      key,
      sigBytes.buffer.slice(
        sigBytes.byteOffset,
        sigBytes.byteOffset + sigBytes.byteLength
      ) as ArrayBuffer,
      signingInput
    );
    if (!valid) return null;

    const payloadJson = new TextDecoder().decode(fromBase64Url(payloadB64));
    const payload = JSON.parse(payloadJson) as Record<string, unknown>;

    const nowSec = Math.floor(Date.now() / 1000);
    if (typeof payload.exp === 'number' && payload.exp < nowSec) {
      return null;
    }

    if (!payload.sub || !payload.email || !payload.role) {
      return null;
    }

    return {
      id: Number(payload.sub),
      full_name: String(payload.full_name || ''),
      email: String(payload.email),
      role: payload.role as UserRole,
      department: String(payload.department || ''),
      sub_role: String(payload.sub_role || ''),
      license_or_staff_id: String(payload.license_or_staff_id || ''),
    };
  } catch {
    return null;
  }
}
