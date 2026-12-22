/**
 * Google · una sola conexión para GA4 y Google Ads (mismo inicio de sesión de Google).
 * GA4: Data API (runReport), igual que 02_GA4.gs.
 * Google Ads: API de Google Ads (GAQL), misma consulta que el script de Ads del piloto.
 *   Requiere GOOGLE_ADS_DEVELOPER_TOKEN con acceso Basic; sin él, solo se conecta GA4.
 */
import { env, URL_BASE } from '../entorno.js';
import { fetchJson, postForm } from '../http.js';
import { n, type Rango } from '../fechas.js';
import { redireccion, type Conector, type Cuenta, type Lote, type Tokens } from './tipos.js';

const ADS_VERSION = process.env.GOOGLE_ADS_API_VERSION || 'v22'; // revisar la versión vigente en developers.google.com/google-ads/api
const SCOPES = ['openid', 'email', 'https://www.googleapis.com/auth/analytics.readonly', 'https://www.googleapis.com/auth/adwords'];
const tokens = (j: any): Tokens => ({ access: j.access_token, refresh: j.refresh_token, expiraEn: Date.now() + (Number(j.expires_in) || 3600) * 1000, scopes: j.scope });
const cab = (t: string) => ({ Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' });
/** El mismo cliente OAuth de Google sirve para el inicio de sesión del portal y para conectar datos. */
const idGoogle = () => process.env.GOOGLE_OAUTH_CLIENT_ID || process.env.GOOGLE_CLIENT_ID || '';
const conAds = () => !!process.env.GOOGLE_ADS_DEVELOPER_TOKEN;
const cabAds = (t: string, loginId?: string) => ({
  ...cab(t), 'developer-token': env('GOOGLE_ADS_DEVELOPER_TOKEN'), ...(loginId ? { 'login-customer-id': loginId } : {})
});
const fechaGA4 = (d: string) => `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`;

/** Reporte de GA4 con paginación: filas [dimensiones..., métricas...]. */
export async function reporteGA4(token: string, propiedad: string, inicio: string, fin: string, dims: string[], mets: string[]): Promise<any[][]> {
  const id = String(propiedad).replace(/\D/g, '');
  const filas: any[][] = [];
  const limite = 100000;
  for (let offset = 0, total = 1; offset < total; offset += limite) {
    const r = await fetchJson(`https://analyticsdata.googleapis.com/v1beta/properties/${id}:runReport`, {
      method: 'POST', headers: cab(token),
      body: JSON.stringify({ dateRanges: [{ startDate: inicio, endDate: fin }], dimensions: dims.map(name => ({ name })), metrics: mets.map(name => ({ name })), limit: limite, offset })
    });
    total = Number(r.rowCount || 0);
    for (const row of r.rows || []) filas.push([...(row.dimensionValues || []).map((v: any) => v.value), ...(row.metricValues || []).map((v: any) => n(v.value))]);
  }
  return filas;
}

export const google: Conector = {
  plataforma: 'google',
  nombre: 'Google (Analytics y Ads)',
  configurado: () => !!(idGoogle() && process.env.GOOGLE_OAUTH_CLIENT_SECRET),

  urlAutorizacion(estado) {
    const q = new URLSearchParams({
      client_id: idGoogle(), redirect_uri: redireccion(URL_BASE()), response_type: 'code',
      scope: (conAds() ? SCOPES : SCOPES.slice(0, 3)).join(' '), access_type: 'offline', prompt: 'consent', include_granted_scopes: 'true', state: estado
    });
    return `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
  },
  async canjearCodigo(codigo) {
    return tokens(await postForm('https://oauth2.googleapis.com/token', {
      grant_type: 'authorization_code', code: codigo, client_id: idGoogle(),
      client_secret: env('GOOGLE_OAUTH_CLIENT_SECRET'), redirect_uri: redireccion(URL_BASE())
    }));
  },
  async renovar(refresh) {
    const t = tokens(await postForm('https://oauth2.googleapis.com/token', {
      grant_type: 'refresh_token', refresh_token: refresh, client_id: idGoogle(), client_secret: env('GOOGLE_OAUTH_CLIENT_SECRET')
    }));
    return { ...t, refresh: t.refresh || refresh }; // Google no siempre devuelve un refresh nuevo
  },

  async cuentasDisponibles(token) {
    const cuentas: Cuenta[] = [];
    let pageToken = '';
    do {
      const r = await fetchJson(`https://analyticsadmin.googleapis.com/v1beta/accountSummaries?pageSize=200${pageToken ? `&pageToken=${pageToken}` : ''}`, { headers: cab(token) });
      for (const a of r.accountSummaries || []) for (const p of a.propertySummaries || [])
        cuentas.push({ tipo: 'ga4', id: String(p.property).replace('properties/', ''), nombre: `${p.displayName} · ${a.displayName}` });
      pageToken = r.nextPageToken || '';
    } while (pageToken);
    if (conAds()) {
      try {
        const r = await fetchJson(`https://googleads.googleapis.com/${ADS_VERSION}/customers:listAccessibleCustomers`, { headers: cabAds(token) });
        for (const rn of r.resourceNames || []) {
          const id = String(rn).split('/').pop()!;
          let nombre = `Cuenta ${id}`;
          try {
            const q = await fetchJson(`https://googleads.googleapis.com/${ADS_VERSION}/customers/${id}/googleAds:search`, {
              method: 'POST', headers: cabAds(token), body: JSON.stringify({ query: 'SELECT customer.descriptive_name, customer.manager FROM customer LIMIT 1' })
            });
            const c = q.results?.[0]?.customer;
            if (c?.manager) continue; // las cuentas de administrador no tienen campañas propias
            if (c?.descriptiveName) nombre = c.descriptiveName;
          } catch { /* sin acceso directo: se lista con el ID */ }
          cuentas.push({ tipo: 'google_ads', id, nombre });
        }
      } catch { /* sin permiso de Ads: solo GA4 */ }
    }
    return cuentas;
  },

  async extraer(token, cuentas, r): Promise<Lote[]> {
    const lotes: Lote[] = [];
    for (const c of cuentas.filter(x => x.tipo === 'ga4')) {
      const trafico = await reporteGA4(token, c.id, r.inicio, r.fin,
        ['date', 'sessionDefaultChannelGroup', 'sessionSourceMedium', 'sessionCampaignName'],
        ['sessions', 'totalUsers', 'newUsers', 'engagedSessions', 'keyEvents', 'totalRevenue', 'activeUsers', 'screenPageViews', 'userEngagementDuration']);
      lotes.push({ fuente: 'ga4', desde: r.inicio, hasta: r.fin, filas: trafico.map(f => ({
        fecha: fechaGA4(f[0]), propiedad: c.id, canal: f[1], fuente_medio: f[2], campana: f[3], sesiones: f[4], usuarios: f[5], usuarios_nuevos: f[6],
        sesiones_comprometidas: f[7], eventos_clave: f[8], ingresos: f[9], usuarios_activos: f[10], vistas: f[11], tiempo_interaccion_seg: f[12] })) });
      const paginas = await reporteGA4(token, c.id, r.inicio, r.fin, ['date', 'pagePath'],
        ['screenPageViews', 'activeUsers', 'userEngagementDuration', 'sessions', 'engagedSessions']);
      lotes.push({ fuente: 'ga4_paginas', desde: r.inicio, hasta: r.fin, filas: paginas.filter(f => f[2] > 0).map(f => ({
        fecha: fechaGA4(f[0]), propiedad: c.id, pagina: f[1], vistas: f[2], usuarios_activos: f[3], tiempo_interaccion_seg: f[4], sesiones: f[5], sesiones_comprometidas: f[6] })) });
    }
    for (const c of cuentas.filter(x => x.tipo === 'google_ads')) {
      if (!conAds()) break;
      const q = 'SELECT segments.date, customer.id, customer.currency_code, campaign.id, campaign.name, campaign.advertising_channel_type, ' +
        'metrics.impressions, metrics.clicks, metrics.cost_micros, metrics.conversions, metrics.conversions_value FROM campaign ' +
        `WHERE segments.date BETWEEN '${r.inicio}' AND '${r.fin}'`;
      const filas: Record<string, any>[] = [];
      let pageToken: string | undefined;
      do {
        const res = await fetchJson(`https://googleads.googleapis.com/${ADS_VERSION}/customers/${c.id}/googleAds:search`, {
          method: 'POST', headers: cabAds(token), body: JSON.stringify({ query: q, ...(pageToken ? { pageToken } : {}) })
        });
        for (const x of res.results || []) filas.push({
          fecha: x.segments.date, cuenta_id: String(x.customer.id), campana_id: String(x.campaign.id), campana: x.campaign.name,
          tipo_campana: x.campaign.advertisingChannelType, moneda: x.customer.currencyCode, impresiones: n(x.metrics.impressions),
          clics: n(x.metrics.clicks), inversion: n(x.metrics.costMicros) / 1e6, conversiones: n(x.metrics.conversions), valor_conversiones: n(x.metrics.conversionsValue)
        });
        pageToken = res.nextPageToken;
      } while (pageToken);
      lotes.push({ fuente: 'google_ads', desde: r.inicio, hasta: r.fin, filas });
    }
    return lotes;
  }
};
