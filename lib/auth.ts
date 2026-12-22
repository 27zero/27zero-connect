import { createRemoteJWKSet, jwtVerify } from 'jose';
import { db, ok } from './db.js';
import { env } from './entorno.js';

/** Usuario del portal tal como lo espera el motor (mismo formato que autenticar_ en Apps Script). */
export interface Usuario { email: string; nombre: string; rol: 'admin' | 'cliente'; clientes: string[]; acceso: 'completo' | 'scorecard'; }

const JWKS = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));

export class ErrorAuth extends Error { codigo = 'auth'; }

/** Verifica el token de "Iniciar sesión con Google" del portal y busca al usuario en la tabla usuarios. */
export async function autenticar(token: string | undefined): Promise<Usuario> {
  if (!token) throw new ErrorAuth('Inicia sesión con Google.');
  let email: string;
  try {
    const { payload } = await jwtVerify(token, JWKS, {
      audience: env('GOOGLE_CLIENT_ID'),
      issuer: ['accounts.google.com', 'https://accounts.google.com']
    });
    if (payload.email_verified !== true) throw new ErrorAuth('El correo de Google no está verificado.');
    email = String(payload.email).toLowerCase();
  } catch (e) {
    if (e instanceof ErrorAuth) throw e;
    throw new ErrorAuth('La sesión no es válida o venció. Vuelve a iniciar sesión.');
  }
  const u = ok(await db().from('usuarios').select('*').eq('email', email).maybeSingle());
  if (!u || !u.activo) throw new ErrorAuth(`Tu cuenta (${email}) no tiene acceso. Pide acceso a 27zero.`);
  const rol = u.rol === 'admin' ? 'admin' : 'cliente';
  const clientes: string[] = u.clientes || [];
  if (rol === 'cliente' && !clientes.length) throw new ErrorAuth('Tu cuenta no tiene clientes asignados.');
  return { email, nombre: u.nombre || email, rol, clientes, acceso: rol === 'admin' ? 'completo' : (u.acceso === 'scorecard' ? 'scorecard' : 'completo') };
}

export function puedeVerCliente(u: Usuario, clienteId: string): boolean {
  return u.rol === 'admin' || u.clientes.includes(clienteId);
}
