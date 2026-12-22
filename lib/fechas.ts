/** Fechas en días calendario de Bogotá (UTC−5, sin horario de verano). Igual que 01_Utilidades.gs. */
export const DIA_MS = 86400000;
const OFFSET = -5 * 3600000;

export const isoUTC = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export const msDe = (iso: string) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
export const hoyBogota = () => isoUTC(Date.now() + OFFSET);

export interface Rango { inicio: string; fin: string; inicioMs: number; finMs: number; }
export function rango(inicioMs: number, finMs: number): Rango { return { inicio: isoUTC(inicioMs), fin: isoUTC(finMs), inicioMs, finMs }; }

/** Rango que termina AYER (Bogotá) y cubre `dias` días. */
export function ultimosDias(dias: number): Rango {
  const fin = msDe(hoyBogota()) - DIA_MS;
  return rango(fin - (Math.max(1, dias) - 1) * DIA_MS, fin);
}
export function partir(r: Rango, tam: number): Rango[] {
  const t: Rango[] = [];
  for (let ini = r.inicioMs; ini <= r.finMs; ini += tam * DIA_MS) t.push(rango(ini, Math.min(ini + (tam - 1) * DIA_MS, r.finMs)));
  return t;
}
/** Medianoche de Bogotá de una fecha, en ms UTC. */
export const medianocheBogota = (iso: string) => msDe(iso) - OFFSET;
/** Fecha (Bogotá) de un instante. */
export const fechaBogota = (instante: string | number | Date) => isoUTC(new Date(instante).getTime() + OFFSET);
export const n = (v: any) => (v === '' || v == null || isNaN(Number(v)) ? 0 : Number(v));
export const pad2 = (x: number) => (x < 10 ? '0' : '') + x;
