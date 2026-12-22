import type { VercelRequest, VercelResponse } from '@vercel/node';
import { completar } from '../../lib/conexiones.js';

/** Regreso de HubSpot / Google / LinkedIn tras autorizar. Redirige al portal con el resultado. */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  const q = req.query as Record<string, string>;
  const volver = (p: Record<string, string>) => res.redirect(302, '/?' + new URLSearchParams(p).toString() + '#conexiones');
  if (q.error) return volver({ conexion: 'cancelada', detalle: String(q.error_description || q.error).slice(0, 200) });
  if (!q.code || !q.state) return volver({ conexion: 'error', detalle: 'Faltan datos en la respuesta de la plataforma.' });
  try {
    const r = await completar(q.state, q.code);
    volver({ conexion: 'ok', cliente: r.clienteId, plataforma: r.plataforma });
  } catch (e: any) {
    console.error(e);
    volver({ conexion: 'error', detalle: String(e.message).slice(0, 200) });
  }
}
