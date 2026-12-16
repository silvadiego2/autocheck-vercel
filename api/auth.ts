import type { VercelRequest, VercelResponse } from '@vercel/node';
import { COOKIE_NAME, createSessionToken, isAuthenticated } from './_auth';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const configuredPassword = process.env.APP_PASSWORD;

  // GET: Verifica se já existe sessão válida ou se senha está desativada
  if (req.method === 'GET') {
    if (!configuredPassword) {
      return res.status(200).json({ authenticated: true, passwordRequired: false });
    }
    return res.status(200).json({
      authenticated: isAuthenticated(req),
      passwordRequired: true
    });
  }

  // POST: Valida a senha enviada e grava cookie HttpOnly
  if (req.method === 'POST') {
    const { password } = req.body || {};

    if (!configuredPassword) {
      return res.status(200).json({ authenticated: true });
    }

    if (typeof password !== 'string' || password !== configuredPassword) {
      return res.status(401).json({ error: 'Senha incorreta.' });
    }

    const token = createSessionToken();
    const isProd = process.env.NODE_ENV === 'production';

    res.setHeader(
      'Set-Cookie',
      `${COOKIE_NAME}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 24 * 30}${
        isProd ? '; Secure' : ''
      }`
    );

    return res.status(200).json({ authenticated: true });
  }

  // DELETE: Logout (limpa o cookie)
  if (req.method === 'DELETE') {
    res.setHeader('Set-Cookie', `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
    return res.status(200).json({ authenticated: false });
  }

  return res.status(405).json({ error: 'Método não permitido.' });
}
