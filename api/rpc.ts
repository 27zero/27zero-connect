import type { VercelRequest, VercelResponse } from '@vercel/node';
import { ejecutar } from '../lib/acciones.js';

/** Punto único del portal: POST {accion, token, ...} → {ok, datos} | {ok:false, codigo, error}. */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return res.status(200).json({ ok: true, servicio: '27zero Connect API' });
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    res.status(200).json({ ok: true, datos: await ejecutar(body) });
  } catch (e: any) {
    const codigo = e.codigo || 'error';
    if (codigo === 'error') console.error(e);
    res.status(200).json({ ok: false, codigo, error: e.message || 'Error del servidor.' });
  }
}
