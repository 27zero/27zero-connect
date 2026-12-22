import { hubspot } from './hubspot.js';
import { google } from './google.js';
import { linkedin, linkedinAds } from './linkedin.js';
import type { Conector, Plataforma } from './tipos.js';

export const CONECTORES: Record<Plataforma, Conector> = { hubspot, google, linkedin, linkedin_ads: linkedinAds };
export function conector(p: string): Conector {
  const c = (CONECTORES as Record<string, Conector>)[p];
  if (!c) throw new Error(`Plataforma desconocida: ${p}`);
  return c;
}
export type { Conector, Plataforma, Cuenta, Lote, Tokens } from './tipos.js';
