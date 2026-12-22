/**
 * HubSpot · app OAuth de 27zero. El cliente pulsa "Conectar HubSpot", elige su portal y acepta.
 * Métricas (igual que 05_HubSpot.gs): contactos creados, MQLs, negocios creados, y por fecha de cierre
 * negocios en cierre / ganados / perdidos con tipo y etapa.
 */
import { env, URL_BASE } from '../entorno.js';
import { fetchJson, postForm } from '../http.js';
import { DIA_MS, partir, fechaBogota, medianocheBogota, isoUTC, n, type Rango } from '../fechas.js';
import { redireccion, type Conector, type Cuenta, type Lote, type Tokens } from './tipos.js';

const API = 'https://api.hubapi.com';
const VERSION = '2026-03';
const PROP_FUENTE = 'hs_analytics_source';
const PROP_MQL = 'hs_v2_date_entered_marketingqualifiedlead';
const SCOPES = ['oauth', 'crm.objects.contacts.read', 'crm.objects.deals.read', 'crm.schemas.deals.read'];

function tokens(j: any): Tokens {
  return { access: j.access_token, refresh: j.refresh_token, expiraEn: Date.now() + (Number(j.expires_in) || 1800) * 1000, scopes: SCOPES.join(' ') };
}
const cab = (t: string) => ({ Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' });

async function buscar(token: string, objeto: string, filtros: any[], propiedades: string[]): Promise<any[]> {
  const res: any[] = [];
  let after: string | undefined;
  do {
    const cuerpo: any = { filterGroups: [{ filters: filtros }], properties: propiedades, limit: 200 };
    if (after) cuerpo.after = after;
    const r = await fetchJson(`${API}/crm/objects/${VERSION}/${objeto}/search`, { method: 'POST', headers: cab(token), body: JSON.stringify(cuerpo) });
    res.push(...(r.results || []));
    after = r.paging?.next?.after;
    if (res.length >= 10000) break; // límite de la búsqueda de HubSpot
    await new Promise(s => setTimeout(s, 150));
  } while (after);
  return res;
}

async function etiquetas(token: string): Promise<{ etapas: Record<string, string>; tipos: Record<string, string> }> {
  const etapas: Record<string, string> = {}, tipos: Record<string, string> = {};
  try {
    const p = await fetchJson(`${API}/crm/v3/pipelines/deals`, { headers: cab(token) });
    for (const pl of p.results || []) for (const st of pl.stages || []) etapas[String(st.id)] = String(st.label).trim();
  } catch { /* se usan los valores internos */ }
  try {
    const p = await fetchJson(`${API}/crm/v3/properties/deals/dealtype`, { headers: cab(token) });
    for (const o of p.options || []) tipos[String(o.value)] = String(o.label).trim();
  } catch { /* idem */ }
  return { etapas, tipos };
}

export const hubspot: Conector = {
  plataforma: 'hubspot',
  nombre: 'HubSpot',
  configurado: () => !!(process.env.HUBSPOT_CLIENT_ID && process.env.HUBSPOT_CLIENT_SECRET),

  urlAutorizacion(estado) {
    const q = new URLSearchParams({ client_id: env('HUBSPOT_CLIENT_ID'), redirect_uri: redireccion(URL_BASE()), scope: SCOPES.join(' '), state: estado });
    return `https://app.hubspot.com/oauth/authorize?${q}`;
  },
  async canjearCodigo(codigo) {
    return tokens(await postForm(`${API}/oauth/v1/token`, {
      grant_type: 'authorization_code', client_id: env('HUBSPOT_CLIENT_ID'), client_secret: env('HUBSPOT_CLIENT_SECRET'),
      redirect_uri: redireccion(URL_BASE()), code: codigo
    }));
  },
  async renovar(refresh) {
    return tokens(await postForm(`${API}/oauth/v1/token`, {
      grant_type: 'refresh_token', client_id: env('HUBSPOT_CLIENT_ID'), client_secret: env('HUBSPOT_CLIENT_SECRET'), refresh_token: refresh
    }));
  },
  async cuentasDisponibles(token) {
    // Un token de HubSpot corresponde a un solo portal: se elige solo.
    const info = await fetchJson(`${API}/oauth/v1/access-tokens/${encodeURIComponent(token)}`);
    return [{ tipo: 'portal', id: String(info.hub_id), nombre: info.hub_domain || `Portal ${info.hub_id}` }];
  },

  async extraer(token, _cuentas, r: Rango): Promise<Lote[]> {
    const { etapas, tipos } = await etiquetas(token);
    const agg = new Map<string, [number, number]>();
    const sumar = (fechaIso: string | undefined, metrica: string, fuente: string | undefined, valor?: any, tipo = '', etapa = '') => {
      if (!fechaIso) return;
      const fecha = fechaBogota(isNaN(Number(fechaIso)) ? fechaIso : Number(fechaIso));
      if (fecha < r.inicio || fecha > r.fin) return;
      const k = [fecha, metrica, fuente || '(sin fuente)', tipo, etapa].join('|');
      const v = agg.get(k) || [0, 0];
      v[0] += 1; v[1] += n(valor);
      agg.set(k, v);
    };
    // Tramos semanales con límites a medianoche de Bogotá (la búsqueda devuelve máx. 10.000 resultados).
    for (const t of partir(r, 7)) {
      const desde = String(medianocheBogota(t.inicio));
      const hasta = String(medianocheBogota(isoUTC(t.finMs + DIA_MS)) - 1);
      const entre = (prop: string) => [{ propertyName: prop, operator: 'BETWEEN', value: desde, highValue: hasta }];

      for (const o of await buscar(token, 'contacts', entre('createdate'), ['createdate', PROP_FUENTE]))
        sumar(o.properties.createdate, 'contactos_creados', o.properties[PROP_FUENTE]);
      for (const o of await buscar(token, 'contacts', entre(PROP_MQL), [PROP_MQL, PROP_FUENTE]))
        sumar(o.properties[PROP_MQL], 'mqls', o.properties[PROP_FUENTE]);
      for (const o of await buscar(token, 'deals', entre('createdate'), ['createdate', 'amount', PROP_FUENTE]))
        sumar(o.properties.createdate, 'negocios_creados', o.properties[PROP_FUENTE], o.properties.amount);
      for (const o of await buscar(token, 'deals', entre('closedate'),
        ['closedate', 'amount', 'dealtype', 'dealstage', 'hs_is_closed_won', 'hs_is_closed_lost', PROP_FUENTE])) {
        const p = o.properties, f = p[PROP_FUENTE];
        const tp = p.dealtype ? (tipos[p.dealtype] || p.dealtype) : '(sin tipo)';
        const et = p.dealstage ? (etapas[String(p.dealstage)] || p.dealstage) : '(sin etapa)';
        sumar(p.closedate, 'negocios_cierre', f, p.amount, tp, et);
        if (String(p.hs_is_closed_won) === 'true') sumar(p.closedate, 'negocios_ganados', f, p.amount, tp, et);
        else if (String(p.hs_is_closed_lost) === 'true') sumar(p.closedate, 'negocios_perdidos', f, p.amount, tp, et);
      }
    }
    const filas = [...agg.entries()].sort().map(([k, v]) => {
      const [fecha, metrica, fuente, tipo, etapa] = k.split('|');
      return { fecha, metrica, fuente, cantidad: v[0], valor: v[1], tipo_negocio: tipo, etapa_negocio: etapa };
    });
    return [{ fuente: 'hubspot', desde: r.inicio, hasta: r.fin, filas }];
  }
};
