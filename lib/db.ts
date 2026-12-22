import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { env } from './entorno.js';

let cliente: SupabaseClient | null = null;

/** Cliente de Supabase con la clave service_role: solo se usa en el servidor. */
export function db(): SupabaseClient {
  if (!cliente) {
    cliente = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), {
      auth: { persistSession: false, autoRefreshToken: false }
    });
  }
  return cliente;
}

/** Lanza el error de Supabase como Error normal. Con maybeSingle() el dato puede ser null: revisarlo. */
export function ok<T>(r: { data: T; error: { message: string } | null }): NonNullable<T> {
  if (r.error) throw new Error(r.error.message);
  return r.data as NonNullable<T>;
}

export async function registrar(fuente: string, clienteId: string, estado: string, filas: number, mensaje = ''): Promise<void> {
  await db().from('registro').insert({ fuente, cliente_id: clienteId, estado, filas, mensaje: mensaje.slice(0, 500) });
}
