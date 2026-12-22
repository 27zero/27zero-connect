import type { VercelRequest, VercelResponse } from '@vercel/node';
import { sincronizarTodo } from '../../lib/sync.js';

/** Sincronización diaria (Vercel Cron). Vercel envía Authorization: Bearer CRON_SECRET. */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) return res.status(401).json({ ok: false });
  const r = await sincronizarTodo();
  res.status(200).json({ ok: true, conexiones: r.ok, errores: r.errores });
}
