/**
 * Acciones del portal. Mismo contrato que doPost de 08_API.gs ({accion, token, ...} → {ok, datos}),
 * así el portal actual funciona sin cambios, más las acciones nuevas de conexiones.
 */
import { autenticar, type Usuario } from './auth.js';
import { db, ok } from './db.js';
import { cargarDatosMotor, clientesDe, guardarNarrativas, rangoDatos } from './datos.js';
import { crearMotor, type ExactosGA4 } from './motor/index.js';
import { reporteGA4 } from './conectores/google.js';
import * as conexiones from './conexiones.js';
import { sincronizarConexion } from './sync.js';
import { rango as rangoDe, msDe } from './fechas.js';

/** Consulta los usuarios exactos de GA4 que el motor pidió en la primera pasada. */
async function exactosGA4(pedidos: Set<string>, permitidos: string[]): Promise<ExactosGA4> {
  const out: ExactosGA4 = {};
  if (!pedidos.size) return out;
  const conns: conexiones.Conexion[] = ok(await db().from('conexiones').select('*').eq('plataforma', 'google').eq('estado', 'activa').in('cliente_id', permitidos));
  const tokens = new Map<string, string>();
  for (const clave of pedidos) {
    const [idsTxt, inicio, fin] = clave.split('|');
    const ids = idsTxt ? idsTxt.split(',') : permitidos;
    let total = { usuarios: 0, usuarios_activos: 0 }, falla = false, alguno = false;
    for (const c of conns.filter(x => ids.includes(x.cliente_id))) {
      for (const p of c.cuentas.filter(x => x.tipo === 'ga4')) {
        try {
          if (!tokens.has(c.id)) tokens.set(c.id, await conexiones.tokenVigente(c));
          const f = (await reporteGA4(tokens.get(c.id)!, p.id, inicio, fin, [], ['totalUsers', 'activeUsers']))[0] || [0, 0];
          total.usuarios += f[0]; total.usuarios_activos += f[1]; alguno = true;
        } catch { falla = true; }
      }
    }
    out[clave] = falla || !alguno ? null : total; // sin dato exacto: el motor usa la suma de filas, como el piloto
  }
  return out;
}

/** Ejecuta una función del motor en dos pasadas (la segunda con los usuarios exactos de GA4). */
async function correrMotor(u: Usuario, fn: string, args: any[]) {
  const datos = await cargarDatosMotor(u);
  const m1 = crearMotor(datos);
  let r = m1.llamar(fn, ...args);
  let escritas = m1.narrativasEscritas;
  if (m1.pedidosGA4.size) {
    const m2 = crearMotor(datos, await exactosGA4(m1.pedidosGA4, datos.clientes.map(c => c.id)));
    r = m2.llamar(fn, ...args);
    escritas = m2.narrativasEscritas;
  }
  await guardarNarrativas(escritas);
  return r;
}

async function usuarios(u: Usuario) {
  if (u.rol !== 'admin') throw new Error('Solo los administradores pueden gestionar usuarios.');
  const filas = ok(await db().from('usuarios').select('*').order('email'));
  const clientes = await clientesDe(u);
  return { usuarios: filas.map((x: any) => ({ ...x, clientes: x.clientes || [], activo: !!x.activo })), clientes: clientes.map(c => ({ id: c.id, nombre: c.nombre })) };
}

async function guardarUsuario(u: Usuario, d: any) {
  if (u.rol !== 'admin') throw new Error('Solo los administradores pueden gestionar usuarios.');
  const email = String(d.email || '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('Escribe un correo válido.');
  const rol = d.rol === 'admin' ? 'admin' : 'cliente';
  const clientes: string[] = rol === 'admin' ? [] : (d.clientes || []).map(String);
  if (rol === 'cliente' && !clientes.length) throw new Error('Elige al menos un cliente para este usuario.');
  if (email === u.email && (rol !== 'admin' || d.activo === false)) throw new Error('No puedes quitarte el rol de administrador ni desactivarte.');
  ok(await db().from('usuarios').upsert({ email, nombre: String(d.nombre || '').slice(0, 80), rol, clientes, acceso: d.acceso === 'scorecard' ? 'scorecard' : 'completo', activo: d.activo !== false }));
  return usuarios(u);
}

export async function ejecutar(body: any): Promise<any> {
  const u = await autenticar(body.token);
  switch (body.accion) {
    case 'opciones': {
      const datos = await cargarDatosMotor(u, false);
      const op = crearMotor(datos).llamar('opcionesWeb_', u);
      op.rangoDatos = await rangoDatos(datos.clientes.map(c => c.id));
      return op;
    }
    case 'consultar': return correrMotor(u, 'consultarWeb_', [u, body.cfg || {}]);
    case 'scorecard': return correrMotor(u, 'scorecardWeb_', [u, body.general || {}, body.secciones || []]);
    case 'narrativa_guardar': return correrMotor(u, 'guardarNarrativaWeb_', [u, body.cfg || {}, body.seccion, body.texto]);
    case 'usuarios_listar': return usuarios(u);
    case 'usuario_guardar': return guardarUsuario(u, body.usuario || {});

    // ---- Conexiones (nuevo) ----
    case 'conexiones_listar': return conexiones.listar(u, String(body.cliente));
    case 'conexion_iniciar': return { url: await conexiones.iniciar(u, String(body.cliente), String(body.plataforma)) };
    case 'conexion_cuentas': return conexiones.elegirCuentas(u, String(body.cliente), String(body.plataforma), body.cuentas || []);
    case 'conexion_quitar': return conexiones.desconectar(u, String(body.cliente), String(body.plataforma));
    case 'conexion_sincronizar': {
      // Una parte de la carga: el portal la llama varias veces (p. ej. de 60 en 60 días) para traer la historia.
      const c: conexiones.Conexion = ok(await db().from('conexiones').select('*').eq('cliente_id', String(body.cliente)).eq('plataforma', String(body.plataforma)).single());
      if (u.rol !== 'admin' && !(u.clientes.includes(c.cliente_id) && u.acceso === 'completo')) throw new Error('No tienes permiso.');
      const desde = String(body.desde || ''), hasta = String(body.hasta || '');
      const r = /^\d{4}-\d{2}-\d{2}$/.test(desde) && /^\d{4}-\d{2}-\d{2}$/.test(hasta) ? rangoDe(msDe(desde), msDe(hasta)) : undefined;
      return { filas: await sincronizarConexion(c, r, !!r) };
    }
    default: throw new Error('Acción no válida.');
  }
}
