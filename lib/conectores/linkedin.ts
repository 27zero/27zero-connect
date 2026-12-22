/**
 * LinkedIn · dos conexiones, porque LinkedIn exige que la Community Management API viva sola en su app:
 *  - linkedin      → página de empresa (Community Management API), app LINKEDIN_PAGE_*
 *  - linkedin_ads  → LinkedIn Ads (Advertising API), app LINKEDIN_ADS_*
 * Misma lógica que 03_LinkedInAds.gs y 04_LinkedInOrganico.gs. Para muchos clientes, ambas en nivel Standard.
 */
import { env, URL_BASE } from '../entorno.js';
import { fetchJson, postForm } from '../http.js';
import { DIA_MS, isoUTC, n, pad2, partir, type Rango } from '../fechas.js';
import { redireccion, type Conector, type Cuenta, type Lote, type Tokens } from './tipos.js';

const BASE = 'https://api.linkedin.com/rest';
const VERSION = () => process.env.LINKEDIN_API_VERSION || '202611';
const tokens = (j: any): Tokens => ({
  access: j.access_token, refresh: j.refresh_token || null,
  expiraEn: Date.now() + (Number(j.expires_in) || 5184000) * 1000, scopes: j.scope || ''
});
const cab = (t: string) => ({ Authorization: `Bearer ${t}`, 'LinkedIn-Version': VERSION(), 'X-Restli-Protocol-Version': '2.0.0' });

function oauth(prefijo: 'LINKEDIN_PAGE' | 'LINKEDIN_ADS', scopes: string[]) {
  const id = () => env(`${prefijo}_CLIENT_ID`), secreto = () => env(`${prefijo}_CLIENT_SECRET`);
  return {
    configurado: () => !!(process.env[`${prefijo}_CLIENT_ID`] && process.env[`${prefijo}_CLIENT_SECRET`]),
    urlAutorizacion(estado: string) {
      const q = new URLSearchParams({ response_type: 'code', client_id: id(), redirect_uri: redireccion(URL_BASE()), state: estado, scope: scopes.join(' ') });
      return `https://www.linkedin.com/oauth/v2/authorization?${q}`;
    },
    async canjearCodigo(codigo: string) {
      return tokens(await postForm('https://www.linkedin.com/oauth/v2/accessToken', {
        grant_type: 'authorization_code', code: codigo, redirect_uri: redireccion(URL_BASE()), client_id: id(), client_secret: secreto()
      }));
    },
    async renovar(refresh: string) {
      // LinkedIn solo entrega refresh token a apps habilitadas para ello; sin él, el cliente reconecta cada ~60 días.
      return tokens(await postForm('https://www.linkedin.com/oauth/v2/accessToken', {
        grant_type: 'refresh_token', refresh_token: refresh, client_id: id(), client_secret: secreto()
      }));
    }
  };
}

export const linkedin: Conector = {
  plataforma: 'linkedin',
  nombre: 'LinkedIn · página',
  ...oauth('LINKEDIN_PAGE', ['r_organization_admin', 'rw_organization_admin', 'r_organization_social']),
  async cuentasDisponibles(token) {
    const h = cab(token);
    const cuentas: Cuenta[] = [];
    try {
      const acl = await fetchJson(`${BASE}/organizationAcls?q=roleAssignee&role=ADMINISTRATOR&state=APPROVED&count=100`, { headers: h });
      for (const e of acl.elements || []) {
        const id = String(e.organization).split(':').pop()!;
        let nombre = `Página ${id}`;
        try { const o = await fetchJson(`${BASE}/organizations/${id}`, { headers: h }); nombre = o.localizedName || nombre; } catch { /* solo ID */ }
        cuentas.push({ tipo: 'pagina', id, nombre });
      }
    } catch { /* sin permiso de páginas */ }
    return cuentas;
  },
  async extraer(token, cuentas, r, opciones = {}): Promise<Lote[]> {
    const h = cab(token);
    const lotes: Lote[] = [];
    for (const c of cuentas.filter(x => x.tipo === 'pagina')) {
      const urn = encodeURIComponent(`urn:li:organization:${c.id}`);
      const porDia: Record<string, any> = {};
      const dia = (f: string) => (porDia[f] ||= { imp: 0, impU: 0, clics: 0, likes: 0, coment: 0, comp: 0, eng: 0, segOrg: 0, segPag: 0, vistas: 0, unicos: 0 });
      for (const t of partir(r, 30)) {
        const ti = `(timeRange:(start:${t.inicioMs},end:${t.finMs + DIA_MS}),timeGranularityType:DAY)`;
        try {
          const share = await fetchJson(`${BASE}/organizationalEntityShareStatistics?q=organizationalEntity&organizationalEntity=${urn}&timeIntervals=${ti}`, { headers: h });
          for (const e of share.elements || []) {
            const s = e.totalShareStatistics || {}, d = dia(isoUTC(e.timeRange.start));
            Object.assign(d, { imp: n(s.impressionCount), impU: n(s.uniqueImpressionsCount), clics: n(s.clickCount), likes: n(s.likeCount), coment: n(s.commentCount), comp: n(s.shareCount), eng: n(s.engagement) });
          }
          const seg = await fetchJson(`${BASE}/organizationalEntityFollowerStatistics?q=organizationalEntity&organizationalEntity=${urn}&timeIntervals=${ti}`, { headers: h });
          for (const e of seg.elements || []) {
            const g = e.followerGains || {}, d = dia(isoUTC(e.timeRange.start));
            d.segOrg = n(g.organicFollowerGain); d.segPag = n(g.paidFollowerGain);
          }
          try {
            const pag = await fetchJson(`${BASE}/organizationPageStatistics?q=organization&organization=${urn}&timeIntervals=${ti}`, { headers: h });
            for (const e of pag.elements || []) {
              const v = e.totalPageStatistics?.views?.allPageViews || {}, d = dia(isoUTC(e.timeRange.start));
              d.vistas = n(v.pageViews); d.unicos = n(v.uniquePageViews);
            }
          } catch { /* visitas opcionales */ }
        } catch (e) {
          if (!opciones.historico) throw e; // en carga histórica, LinkedIn rechaza tramos antiguos: se saltan
        }
      }
      // Seguidores totales: el total de hoy menos las ganancias de los días posteriores.
      let totalHoy: number | null = null;
      try { totalHoy = n((await fetchJson(`${BASE}/networkSizes/${urn}?edgeType=COMPANY_FOLLOWED_BY_MEMBER`, { headers: h })).firstDegreeSize); } catch { /* sin total */ }
      const totales: Record<string, number> = {};
      if (totalHoy !== null) {
        let acum = 0;
        for (const f of Object.keys(porDia).sort().reverse()) { totales[f] = totalHoy - acum; acum += porDia[f].segOrg + porDia[f].segPag; }
      }
      const fechas = Object.keys(porDia).filter(f => f >= r.inicio && f <= r.fin).sort();
      lotes.push({ fuente: 'linkedin_org', desde: opciones.historico && fechas.length ? fechas[0] : r.inicio, hasta: r.fin, filas: fechas.map(f => {
        const d = porDia[f];
        return { fecha: f, org_id: c.id, impresiones: d.imp, impresiones_unicas: d.impU, clics: d.clics, reacciones: d.likes, comentarios: d.coment,
          compartidos: d.comp, tasa_interaccion: d.eng, seguidores_organicos_nuevos: d.segOrg, seguidores_pagados_nuevos: d.segPag,
          vistas_pagina: d.vistas, visitantes_unicos: d.unicos, seguidores_totales: totalHoy === null ? '' : totales[f] };
      }) });
    }
    return lotes;
  }
};

export const linkedinAds: Conector = {
  plataforma: 'linkedin_ads',
  nombre: 'LinkedIn Ads',
  ...oauth('LINKEDIN_ADS', ['r_ads', 'r_ads_reporting']),
  async cuentasDisponibles(token) {
    const h = cab(token);
    const cuentas: Cuenta[] = [];
    try {
      const ads = await fetchJson(`${BASE}/adAccountUsers?q=authenticatedUser&count=100`, { headers: h });
      for (const e of ads.elements || []) {
        const id = String(e.account).split(':').pop()!;
        let nombre = `Cuenta publicitaria ${id}`;
        try { const a = await fetchJson(`${BASE}/adAccounts/${id}`, { headers: h }); nombre = a.name || nombre; } catch { /* solo ID */ }
        cuentas.push({ tipo: 'ads', id, nombre });
      }
    } catch { /* sin permiso de Ads */ }
    return cuentas;
  },
  async extraer(token, cuentas, r): Promise<Lote[]> {
    const h = cab(token);
    const lotes: Lote[] = [];
    for (const c of cuentas.filter(x => x.tipo === 'ads')) {
      const info = await fetchJson(`${BASE}/adAccounts/${c.id}`, { headers: h });
      const nombres: Record<string, string> = {};
      let pageToken = '';
      for (let i = 0; i < 20; i++) {
        const res = await fetchJson(`${BASE}/adAccounts/${c.id}/adCampaigns?q=search&pageSize=1000${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ''}`, { headers: h });
        for (const x of res.elements || []) nombres[String(x.id)] = x.name;
        pageToken = res.metadata?.nextPageToken;
        if (!pageToken) break;
      }
      const campos = ['dateRange', 'pivotValues', 'impressions', 'clicks', 'landingPageClicks', 'costInLocalCurrency', 'externalWebsiteConversions', 'oneClickLeads', 'totalEngagements'].join(',');
      const filas: Record<string, any>[] = [];
      for (const t of partir(r, 30)) {
        const a = new Date(t.inicioMs), b = new Date(t.finMs);
        const url = `${BASE}/adAnalytics?q=analytics&pivot=CAMPAIGN&timeGranularity=DAILY` +
          `&dateRange=(start:(year:${a.getUTCFullYear()},month:${a.getUTCMonth() + 1},day:${a.getUTCDate()}),end:(year:${b.getUTCFullYear()},month:${b.getUTCMonth() + 1},day:${b.getUTCDate()}))` +
          `&accounts=List(${encodeURIComponent(`urn:li:sponsoredAccount:${c.id}`)})&fields=${campos}`;
        const res = await fetchJson(url, { headers: h });
        for (const e of res.elements || []) {
          const s = e.dateRange.start;
          const campId = String((e.pivotValues || [''])[0] || '').split(':').pop()!;
          filas.push({ fecha: `${s.year}-${pad2(s.month)}-${pad2(s.day)}`, cuenta_id: c.id, campana_id: campId, campana: nombres[campId] || '',
            moneda: info.currency || '', impresiones: n(e.impressions), clics: n(e.clicks), clics_landing: n(e.landingPageClicks),
            inversion: n(e.costInLocalCurrency), conversiones: n(e.externalWebsiteConversions), leads: n(e.oneClickLeads), interacciones: n(e.totalEngagements) });
        }
      }
      lotes.push({ fuente: 'linkedin_ads', desde: r.inicio, hasta: r.fin, filas });
    }

    return lotes;
  }
};
