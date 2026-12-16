import type { VercelRequest } from '@vercel/node';
import crypto from 'crypto';

export const COOKIE_NAME = 'autocheck_session';

function getSigningSecret(): string {
  return process.env.AUTH_SECRET || process.env.APP_PASSWORD || 'fallback-dev-secret';
}

export function createSessionToken(username: string): string {
  const secret = getSigningSecret();
  return crypto
    .createHmac('sha256', secret)
    .update(`autocheck-v3:${username.toLowerCase().trim()}`)
    .digest('hex');
}

export function isAuthenticated(req: VercelRequest): boolean {
  const configuredPassword = process.env.APP_PASSWORD;
  if (!configuredPassword) return true;

  const configuredUser = (process.env.APP_USER || 'admin').toLowerCase().trim();

  const cookieHeader = req.headers.cookie || '';
  const cookies = Object.fromEntries(
    cookieHeader.split(';').map((part) => {
      const [k, ...v] = part.trim().split('=');
      return [k, v.join('=')];
    })
  );

  const token = cookies[COOKIE_NAME];
  if (!token) return false;

  const expected = createSessionToken(configuredUser);
  if (token.length !== expected.length) return false;

  return crypto.timingSafeEqual(Buffer.from(token), Buffer.from(expected));
}
