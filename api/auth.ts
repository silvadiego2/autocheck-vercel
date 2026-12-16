import type { VercelRequest, VercelResponse } from '@vercel/node';
import { COOKIE_NAME, createSessionToken, isAuthenticated } from './_auth';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const configuredPassword = process.env.APP_PASSWORD;
  const configuredUser = (process.env.APP_USER || 'admin').toLowerCase().trim();

  if (req.method === 'GET') {
    if (!configuredPassword) {
      return res.status(200).json({ authenticated: true, authRequired: false });
    }
    return res.status(200).json({
      authenticated: isAuthenticated(req),
      authRequired: true
    });
  }

  if (req.method === 'POST') {
    const { username, password } = req.body || {};

    if (!configuredPassword) {
      return res.status(200).json({ authenticated: true });
    }

    const inputUser = typeof username === 'string' ? username.toLowerCase().trim() : '';

    if (
      inputUser !== configuredUser ||
      typeof password !== 'string' ||
      password !== configuredPassword
    ) {
      return res.status(401).json({ error: 'Usuário ou senha incorretos.' });
    }

    const token = createSessionToken(configuredUser);
    const isProd = process.env.NODE_ENV === 'production';

    res.setHeader(
      'Set-Cookie',
      `${COOKIE_NAME}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 24 * 30}${
        isProd ? '; Secure' : ''
      }`
    );

    return res.status(200).json({ authenticated: true });
  }

  if (req.method === 'DELETE') {
    res.setHeader('Set-Cookie', `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
    return res.status(200).json({ authenticated: false });
  }

  return res.status(405).json({ error: 'Método não permitido.' });
}
