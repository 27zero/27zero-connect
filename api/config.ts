import type { VercelRequest, VercelResponse } from '@vercel/node';

/** Configuración pública del portal (el ID de cliente de Google no es secreto). */
export default function handler(_req: VercelRequest, res: VercelResponse) {
  const cfg = { API_URL: '/api/rpc', GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID || '', DEMO: false };
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=300');
  res.status(200).send(`window.APP_CONFIG = ${JSON.stringify(cfg)};`);
}
