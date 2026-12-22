/** Conexiones OAuth de cada cliente: inicio, callback, elección de cuentas y tokens siempre vigentes. */
import { db, ok, registrar } from './db.js';
import { cifrar, descifrar, aleatorio } from './cripto.js';
import { conector, CONECTORES, type Cuenta, type Plataforma, type Tokens } from './conectores/index.js';
import { puedeVerCliente, type Usuario } from './auth.js';

export interface Conexion {
  id: string; cliente_id: string; plataforma: Plataforma; cuentas: Cuenta[]; disponibles: Cuenta[];
  access_token: string | null; refresh_token: string | null; expira: string | null; estado: string; error: string;
  ultimo_sync: string | null; conectado_por: string;
}

/** Vista segura para el portal (sin tokens). */
export function publica(c: Conexion) {
  const { access_token, refresh_token, ...resto } = c;
  return resto;
}

function exigirAdminDe(u: Usuario, clienteId: string) {
  // Conectan los admins de 27zero o los usuarios del propio cliente con acceso completo.
  if (!(u.rol === 'admin' || (puedeVerCliente(u, clienteId) && u.acceso === 'completo')))
    throw new Error('No tienes permiso para conectar plataformas de este cliente.');
}

export async function listar(u: Usuario, clienteId: string) {
  if (!puedeVerCliente(u, clienteId)) throw new Error('No tienes acceso a este cliente.');
  const filas: Conexion[] = ok(await db().from('conexiones').select('*').eq('cliente_id', clienteId));
  return Object.values(CONECTORES).map(k => {
    const c = filas.find(f => f.plataforma === k.plataforma);
    return { plataforma: k.plataforma, nombre: k.nombre, disponible: k.configurado(), conexion: c ? publica(c) : null };
  });
}

/** Paso 1: crea el "state" anti-CSRF y devuelve la URL de autorización de la plataforma. */
export async function iniciar(u: Usuario, clienteId: string, plataforma: string): Promise<string> {
  exigirAdminDe(u, clienteId);
  const k = conector(plataforma);
  if (!k.configurado()) throw new Error(`${k.nombre} todavía no está habilitado en el servidor.`);
  const estado = aleatorio();
  ok(await db().from('oauth_estados').insert({ estado, cliente_id: clienteId, plataforma, email: u.email }));
  return k.urlAutorizacion(estado);
}

/** Paso 2 (callback): canjea el código, guarda tokens cifrados y la lista de cuentas para elegir. */
export async function completar(estado: string, codigo: string): Promise<{ clienteId: string; plataforma: string; cuentas: number }> {
  const e = ok(await db().from('oauth_estados').select('*').eq('estado', estado).maybeSingle());
  if (!e) throw new Error('La solicitud de conexión no es válida o ya se usó. Vuelve a intentarlo.');
  await db().from('oauth_estados').delete().eq('estado', estado);
  if (Date.now() - new Date(e.creado).getTime() > 15 * 60000) throw new Error('La solicitud de conexión venció. Vuelve a intentarlo.');
  const k = conector(e.plataforma);
  const t = await k.canjearCodigo(codigo);
  const disponibles = await k.cuentasDisponibles(t.access);
  // Si solo hay una cuenta (siempre en HubSpot), queda elegida de una vez.
  const cuentas = disponibles.length === 1 ? disponibles : [];
  ok(await db().from('conexiones').upsert({
    cliente_id: e.cliente_id, plataforma: e.plataforma, cuentas, disponibles,
    access_token: cifrar(t.access), refresh_token: cifrar(t.refresh), expira: t.expiraEn ? new Date(t.expiraEn).toISOString() : null,
    scopes: t.scopes || '', conectado_por: e.email, estado: cuentas.length ? 'activa' : 'pendiente', error: ''
  }, { onConflict: 'cliente_id,plataforma' }));
  await registrar(`Conexión ${k.nombre}`, e.cliente_id, 'OK', disponibles.length, `Conectado por ${e.email}`);
  return { clienteId: e.cliente_id, plataforma: e.plataforma, cuentas: disponibles.length };
}

/** El usuario elige qué cuentas usar (propiedades GA4, cuentas de Ads, páginas…). */
export async function elegirCuentas(u: Usuario, clienteId: string, plataforma: string, ids: string[]) {
  exigirAdminDe(u, clienteId);
  const c: Conexion = ok(await db().from('conexiones').select('*').eq('cliente_id', clienteId).eq('plataforma', plataforma).single());
  const cuentas = c.disponibles.filter(d => ids.includes(`${d.tipo}:${d.id}`));
  if (!cuentas.length) throw new Error('Elige al menos una cuenta.');
  ok(await db().from('conexiones').update({ cuentas, estado: 'activa', error: '' }).eq('id', c.id));
  return listar(u, clienteId);
}

export async function desconectar(u: Usuario, clienteId: string, plataforma: string) {
  exigirAdminDe(u, clienteId);
  ok(await db().from('conexiones').delete().eq('cliente_id', clienteId).eq('plataforma', plataforma));
  await registrar(`Conexión ${plataforma}`, clienteId, 'DESCONECTADA', 0, `Por ${u.email}`);
  return listar(u, clienteId);
}

/** Devuelve un access token vigente; lo renueva si vence en menos de 5 minutos. */
export async function tokenVigente(c: Conexion): Promise<string> {
  const vence = c.expira ? new Date(c.expira).getTime() : Infinity;
  const access = descifrar(c.access_token);
  if (access && vence - Date.now() > 5 * 60000) return access;
  const refresh = descifrar(c.refresh_token);
  if (!refresh) throw new Error('El permiso venció y la plataforma no permite renovarlo solo: hay que volver a conectar.');
  let t: Tokens;
  try { t = await conector(c.plataforma).renovar(refresh); }
  catch (e: any) {
    await db().from('conexiones').update({ estado: 'error', error: 'No se pudo renovar el permiso: vuelve a conectar. ' + String(e.message).slice(0, 200) }).eq('id', c.id);
    throw e;
  }
  ok(await db().from('conexiones').update({
    access_token: cifrar(t.access), refresh_token: cifrar(t.refresh || refresh),
    expira: t.expiraEn ? new Date(t.expiraEn).toISOString() : null
  }).eq('id', c.id));
  return t.access;
}
