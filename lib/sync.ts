/** Sincronización: trae los últimos días de cada conexión activa y reemplaza esa ventana en filas_fuente. */
import { db, ok, registrar } from './db.js';
import { conector, type Lote } from './conectores/index.js';
import { tokenVigente, type Conexion } from './conexiones.js';
import { ultimosDias, type Rango } from './fechas.js';

/** Días que se vuelven a pedir en cada sincronización (corrige datos tardíos y cambios en el CRM). */
export const DIAS_VENTANA: Record<string, number> = { hubspot: 35, google: 7, linkedin: 7, linkedin_ads: 7 };

function agrupar(lotes: Lote[]): Lote[] {
  const m = new Map<string, Lote>();
  for (const l of lotes) {
    const x = m.get(l.fuente);
    if (!x) m.set(l.fuente, { ...l, filas: [...l.filas] });
    else { x.filas.push(...l.filas); if (l.desde < x.desde) x.desde = l.desde; if (l.hasta > x.hasta) x.hasta = l.hasta; }
  }
  return [...m.values()];
}

export async function sincronizarConexion(c: Conexion, r?: Rango, historico = false): Promise<number> {
  const k = conector(c.plataforma);
  const rango = r || ultimosDias(DIAS_VENTANA[c.plataforma] || 7);
  try {
    const token = await tokenVigente(c);
    const lotes = agrupar(await k.extraer(token, c.cuentas, rango, { historico }));
    let total = 0;
    for (const l of lotes) {
      total += ok(await db().rpc('reemplazar_ventana', { p_cliente: c.cliente_id, p_fuente: l.fuente, p_desde: l.desde, p_hasta: l.hasta, p_filas: l.filas })) as number;
    }
    ok(await db().from('conexiones').update({ ultimo_sync: new Date().toISOString(), estado: 'activa', error: '' }).eq('id', c.id));
    await registrar(k.nombre, c.cliente_id, 'OK', total, `${rango.inicio} a ${rango.fin}${historico ? ' (histórico)' : ''}`);
    return total;
  } catch (e: any) {
    await db().from('conexiones').update({ estado: 'error', error: String(e.message).slice(0, 500) }).eq('id', c.id);
    await registrar(k.nombre, c.cliente_id, 'ERROR', 0, e.message);
    throw e;
  }
}

/** Todas las conexiones activas (lo llama el cron diario). */
export async function sincronizarTodo(): Promise<{ ok: number; errores: number }> {
  const conexiones: Conexion[] = ok(await db().from('conexiones').select('*').in('estado', ['activa', 'error']).neq('cuentas', '[]'));
  let bien = 0, mal = 0;
  for (const c of conexiones) {
    try { await sincronizarConexion(c); bien++; } catch { mal++; }
  }
  return { ok: bien, errores: mal };
}
