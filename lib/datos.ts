import { db, ok } from './db.js';
import { unificar } from './unificar.js';
import type { Usuario } from './auth.js';
import type { DatosMotor } from './motor/index.js';

export interface Cliente { id: string; nombre: string; activo: boolean; marca: Record<string, string>; blog_ruta: string; }

export async function clientesDe(u: Usuario): Promise<Cliente[]> {
  const todos: Cliente[] = ok(await db().from('clientes').select('*').eq('activo', true).order('nombre'));
  return u.rol === 'admin' ? todos : todos.filter(c => u.clientes.includes(c.id));
}

/** Precarga lo que el motor necesita para este usuario (solo sus clientes). */
export async function cargarDatosMotor(u: Usuario, conFilas = true): Promise<DatosMotor> {
  const clientes = await clientesDe(u);
  const ids = clientes.map(c => c.id);
  const nombres: Record<string, string> = Object.fromEntries(clientes.map(c => [c.id, c.nombre]));
  const [crudas, narrativas, competidores] = await Promise.all([
    conFilas && ids.length ? db().rpc('filas_de_clientes', { p_clientes: ids }).then(ok) : Promise.resolve([]),
    db().from('narrativas').select('*').then(ok),
    ids.length ? db().from('linkedin_competidores').select('*').in('cliente_id', ids).then(ok) : Promise.resolve([])
  ]);
  const filas = ((crudas as any[]) || [])
    .map(x => unificar(x.f, { ...x.d, cliente_id: x.c }, nombres[x.c] || x.c))
    .filter((x): x is Record<string, any> => !!x);
  return {
    clientes: clientes.map(c => ({ id: c.id, nombre: c.nombre, marca: c.marca || {} })),
    filas,
    narrativas: narrativas as any[],
    competidores: (competidores as any[]).map(r => ({ mes: r.mes, cliente_id: r.cliente_id, competidor: r.competidor, ...r.datos }))
  };
}

export async function rangoDatos(ids: string[]): Promise<{ min: string; max: string }> {
  if (!ids.length) return { min: '', max: '' };
  return ok(await db().rpc('rango_de_clientes', { p_clientes: ids })) as any;
}

/** Guarda las narrativas que el motor escribió durante la petición. */
export async function guardarNarrativas(escritas: Record<string, any>[]): Promise<void> {
  for (const n of escritas) {
    if (!n.texto) { await db().from('narrativas').delete().eq('clave', n.clave).eq('seccion', n.seccion); continue; }
    ok(await db().from('narrativas').upsert({ ...n, actualizado: new Date().toISOString() }));
  }
}
