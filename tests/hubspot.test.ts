import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hubspot } from '../lib/conectores/hubspot.js';
import { rango, msDe } from '../lib/fechas.js';

test('HubSpot: agrupa por día de Bogotá, métrica, tipo y etapa', async () => {
  const llamadas: string[] = [];
  globalThis.fetch = (async (url: string, init?: any) => {
    llamadas.push(url);
    const json = (o: any) => new Response(JSON.stringify(o), { status: 200 });
    if (url.includes('/pipelines/deals')) return json({ results: [{ stages: [{ id: 'closedwon', label: 'Closed Won' }] }] });
    if (url.includes('/properties/deals/dealtype')) return json({ options: [{ value: 'newbusiness', label: 'New Business' }] });
    const body = JSON.parse(init.body);
    const prop = body.filterGroups[0].filters[0].propertyName;
    const desde = Number(body.filterGroups[0].filters[0].value);
    if (desde !== msDe('2026-11-01') + 5 * 3600000) return json({ results: [] }); // solo el primer tramo trae datos
    if (url.includes('/contacts/') && prop === 'createdate') return json({ results: [{ properties: { createdate: '2026-11-02T04:30:00Z', hs_analytics_source: 'ORGANIC_SEARCH' } }] });
    if (url.includes('/deals/') && prop === 'closedate') return json({ results: [{ properties: { closedate: '2026-11-03T15:00:00Z', amount: '1000', dealtype: 'newbusiness', dealstage: 'closedwon', hs_is_closed_won: 'true', hs_analytics_source: 'DIRECT' } }] });
    return json({ results: [] });
  }) as any;
  const [lote] = await hubspot.extraer('tok', [], rango(msDe('2026-11-01'), msDe('2026-11-07')));
  assert.equal(lote.fuente, 'hubspot');
  // 04:30 UTC del 2 nov = 23:30 del 1 nov en Bogotá
  assert.deepEqual(lote.filas.find(f => f.metrica === 'contactos_creados'), { fecha: '2026-11-01', metrica: 'contactos_creados', fuente: 'ORGANIC_SEARCH', cantidad: 1, valor: 0, tipo_negocio: '', etapa_negocio: '' });
  const gan = lote.filas.find(f => f.metrica === 'negocios_ganados')!;
  assert.equal(gan.tipo_negocio, 'New Business'); assert.equal(gan.etapa_negocio, 'Closed Won'); assert.equal(gan.valor, 1000);
  assert.equal(lote.filas.filter(f => f.metrica === 'negocios_cierre').length, 1);
});
