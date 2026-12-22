/**
 * Motor de consultas: ejecuta EXACTAMENTE el mismo código del piloto (07_Consultas.gs y 08_API.gs)
 * dentro de un contexto aislado de Node. Lo único que cambia es de dónde salen los datos:
 * en vez de pestañas de Google Sheets, filas precargadas desde Supabase.
 * Así los números del producto nuevo son idénticos a los del portal actual.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import vm from 'node:vm';
import type { Usuario } from '../auth.js';

const DIR = join(dirname(fileURLToPath(import.meta.url)), 'gs');
const ARCHIVOS = ['00_Config.gs', '01_Utilidades.gs', '07_Consultas.gs', '08_API.gs'];
const codigo = new vm.Script(ARCHIVOS.map(a => readFileSync(join(DIR, a), 'utf8')).join('\n;\n'), { filename: 'motor-gs.js' });

const OFFSET_BOGOTA = -5 * 3600000; // Colombia no tiene horario de verano

/** Datos que el motor necesita para una petición. */
export interface DatosMotor {
  clientes: { id: string; nombre: string; marca: Record<string, string> }[];
  filas: Record<string, any>[];                 // filas unificadas
  narrativas: Record<string, any>[];            // filas de la tabla narrativas
  competidores: Record<string, any>[];          // filas con las columnas de linkedin_competidores
}

export interface Motor {
  llamar<T = any>(fn: string, ...args: any[]): T;
  narrativasEscritas: Record<string, any>[];     // escrituras pendientes de guardar en la base
  /** Periodos para los que el motor pidió usuarios exactos de GA4: "ids|inicio|fin". */
  pedidosGA4: Set<string>;
}

/** Usuarios exactos de GA4 por periodo (ver usuariosExactosGA4_ en 02_GA4.gs). */
export type ExactosGA4 = Record<string, { usuarios: number; usuarios_activos: number } | null>;
export const claveGA4 = (ids: string[], inicio: string, fin: string) => `${[...ids].sort().join(',')}|${inicio}|${fin}`;

function hojaFalsa(encabezados: string[], filas: any[][]) {
  return {
    getLastRow: () => filas.length + 1,
    getLastColumn: () => encabezados.length,
    getRange: (r: number, c: number, nr: number, nc: number) => ({
      getValues: () => [encabezados, ...filas].slice(r - 1, r - 1 + nr).map(f => f.slice(c - 1, c - 1 + nc))
    })
  };
}

export function crearMotor(datos: DatosMotor, exactos: ExactosGA4 = {}): Motor {
  const narrativasEscritas: Record<string, any>[] = [];
  const pedidosGA4 = new Set<string>();
  const ctx: any = {
    console,
    Utilities: {
      formatDate(d: Date, tz: string, f: string) {
        const o = new Date(d.getTime() + (tz === 'UTC' ? 0 : OFFSET_BOGOTA));
        const p = (x: number) => (x < 10 ? '0' : '') + x;
        let s = `${o.getUTCFullYear()}-${p(o.getUTCMonth() + 1)}-${p(o.getUTCDate())}`;
        if (f.includes('HH')) s += ` ${p(o.getUTCHours())}:${p(o.getUTCMinutes())}`;
        return s;
      },
      computeDigest: (_a: string, txt: string) => { let h = 0; for (let i = 0; i < txt.length; i++) h = (h * 31 + txt.charCodeAt(i)) | 0; return String(h); },
      base64EncodeWebSafe: (x: string) => String(x) + '________________________________',
      DigestAlgorithm: { SHA_256: 'sha256' }
    },
    SpreadsheetApp: { getActive: () => ({ getSpreadsheetTimeZone: () => 'America/Bogota', getSheetByName: () => null }) },
    CacheService: { getScriptCache: () => ({ get: () => null, put() {}, putAll() {}, getAll: () => ({}) }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => null, setProperty() {} }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, waitLock() {}, releaseLock() {} }) }
  };
  vm.createContext(ctx);
  codigo.runInContext(ctx);

  // ---- Fuentes de datos: reemplazan la lectura de pestañas ----
  const enc: string[] = ctx.ENCABEZADOS.datos_unificados;
  const filas = datos.filas.map(r => { const o: any = {}; enc.forEach(h => { o[h] = r[h] ?? ''; }); return o; });
  ctx.leerUnificado_ = () => filas;
  ctx.todosLosClientes_ = () => datos.clientes;
  ctx.listarConsultas_ = () => [];
  ctx.log_ = () => {};
  ctx.leerUsuarios_ = () => ({});
  ctx.leerNarrativas_ = (clave: string) => {
    const o: any = {};
    datos.narrativas.filter(r => r.clave === clave).forEach(r => {
      o[r.seccion] = { texto: r.texto, autor: r.autor, actualizado: String(r.actualizado).slice(0, 16).replace('T', ' ') };
    });
    return o;
  };
  ctx.upsertNarrativa_ = (clave: string, seccion: string, clientes: string, desde: string, hasta: string, texto: string, autor: string) => {
    narrativasEscritas.push({ clave, seccion, clientes, desde, hasta, texto, autor });
    if (!texto) return null;
    return { texto, autor, actualizado: ctx.Utilities.formatDate(new Date(), 'America/Bogota', 'yyyy-MM-dd HH:mm') };
  };
  const encComp: string[] = ctx.ENCABEZADOS.linkedin_competidores;
  const hojaComp = hojaFalsa(encComp, datos.competidores.map(r => encComp.map(h => r[h] ?? '')));
  const hojaOriginal = ctx.hoja_;
  ctx.hoja_ = (nombre: string) => (nombre === 'linkedin_competidores' ? hojaComp : hojaOriginal(nombre));
  // Los usuarios no se suman día a día: el motor los pide a GA4 por periodo. Aquí se responde con lo
  // que se consultó antes (segunda pasada); en la primera pasada solo se anotan los periodos pedidos.
  ctx.usuariosExactosGA4_ = (ids: string[], inicio: string, fin: string) => {
    const k = claveGA4(ids || [], inicio, fin);
    pedidosGA4.add(k);
    return exactos[k] ?? null;
  };

  return {
    narrativasEscritas,
    pedidosGA4,
    llamar(fn, ...args) {
      if (typeof ctx[fn] !== 'function') throw new Error(`El motor no tiene la función ${fn}.`);
      return ctx[fn](...args);
    }
  };
}

/** Usuario en el formato que espera el código del piloto. */
export function usuarioMotor(u: Usuario) { return { ...u }; }
