import type { Rango } from '../fechas.js';

export type Plataforma = 'hubspot' | 'google' | 'linkedin' | 'linkedin_ads';

export interface Tokens { access: string; refresh?: string | null; expiraEn?: number | null; scopes?: string; }

/** Una cuenta que el usuario puede elegir tras conectar (portal de HubSpot, propiedad GA4, cuenta de Ads, página de LinkedIn…). */
export interface Cuenta { tipo: string; id: string; nombre: string; }

/** Resultado de una extracción: filas crudas por fuente (mismas columnas que las pestañas raw_* del piloto). */
export interface Lote { fuente: string; desde: string; hasta: string; filas: Record<string, any>[]; }

export interface Conector {
  plataforma: Plataforma;
  nombre: string;
  /** ¿Están las credenciales de la app (client id/secret) configuradas en el servidor? */
  configurado(): boolean;
  urlAutorizacion(estado: string): string;
  canjearCodigo(codigo: string): Promise<Tokens>;
  renovar(refresh: string): Promise<Tokens>;
  cuentasDisponibles(token: string): Promise<Cuenta[]>;
  extraer(token: string, cuentas: Cuenta[], r: Rango, opciones?: { historico?: boolean }): Promise<Lote[]>;
}

export const redireccion = (base: string) => `${base}/api/oauth/callback`;
