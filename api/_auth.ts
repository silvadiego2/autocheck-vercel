import type { VercelRequest } from '@vercel/node';
import crypto from 'crypto';

export const COOKIE_NAME = 'autocheck_session';

function getSigningSecret(): string {
  return process.env.AUTH_SECRET || process.env.APP_PASSWORD || 'fallback-dev-secret';
}

export function createSessionToken(): string {
  const secret = getSigningSecret();
  return crypto.createHmac('sha256', secret).update('autocheck-authenticated-v1').digest('hex');
}

export function isAuthenticated(req: VercelRequest): boolean {
  const configuredPassword = process.env.APP_PASSWORD;
  if (!configuredPassword) return true; // Liberado se APP_PASSWORD não foi configurada

  const cookieHeader = req.headers.cookie || '';
  const cookies = Object.fromEntries(
    cookieHeader.split(';').map((part) => {
      const [k, ...v] = part.trim().split('=');
      return [k, v.join('=')];
    })
  );

  const token = cookies[COOKIE_NAME];
  if (!token) return false;

  const expected = createSessionToken();
  if (token.length !== expected.length) return false;

  return crypto.timingSafeEqual(Buffer.from(token), Buffer.from(expected));
}
