import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { env } from './entorno.js';

/**
 * Cifrado de tokens OAuth con AES-256-GCM. TOKEN_KEY = 32 bytes en base64
 * (genera uno con: openssl rand -base64 32). Si la base se filtra, los tokens no sirven sin esta clave.
 */
function clave(): Buffer {
  const k = Buffer.from(env('TOKEN_KEY'), 'base64');
  if (k.length !== 32) throw new Error('TOKEN_KEY debe tener 32 bytes en base64.');
  return k;
}

export function cifrar(texto: string | null | undefined): string | null {
  if (!texto) return null;
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', clave(), iv);
  const datos = Buffer.concat([c.update(texto, 'utf8'), c.final()]);
  return ['v1', iv.toString('base64'), c.getAuthTag().toString('base64'), datos.toString('base64')].join('.');
}

export function descifrar(guardado: string | null | undefined): string | null {
  if (!guardado) return null;
  const [v, iv, tag, datos] = guardado.split('.');
  if (v !== 'v1') throw new Error('Formato de token cifrado desconocido.');
  const d = createDecipheriv('aes-256-gcm', clave(), Buffer.from(iv, 'base64'));
  d.setAuthTag(Buffer.from(tag, 'base64'));
  return Buffer.concat([d.update(Buffer.from(datos, 'base64')), d.final()]).toString('utf8');
}

export function aleatorio(bytes = 24): string { return randomBytes(bytes).toString('base64url'); }
