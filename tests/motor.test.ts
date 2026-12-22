import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearMotor, claveGA4 } from '../lib/motor/index.js';
import { unificar } from '../lib/unificar.js';

const admin = { email: 'a@27zero.agency', nombre: 'A', rol: 'admin', clientes: [], acceso: 'completo' };
const clientes = [{ id: 'doctums', nombre: 'Doctums', marca: {} }];

function filas() {
  const out: any[] = [];
  for (const d of ['2026-11-05', '2026-11-20', '2026-10-10']) {
    out.push(unificar('hubspot', { fecha: d, cliente_id: 'doctums', metrica: 'mqls', fuente: 'ORGANIC_SEARCH', cantidad: 2, valor: 0 }, 'Doctums'));
    out.push(unificar('hubspot', { fecha: d, cliente_id: 'doctums', metrica: 'negocios_ganados', fuente: 'DIRECT', cantidad: 1, valor: 1000, tipo_negocio: 'New Business', etapa_negocio: 'Closed Won' }, 'Doctums'));
    out.push(unificar('ga4', { fecha: d, cliente_id: 'doctums', canal: 'Direct', fuente_medio: '(direct) / (none)', campana: '(not set)', sesiones: 100, usuarios: 80, usuarios_activos: 70, vistas: 200, sesiones_comprometidas: 40, tiempo_interaccion_seg: 600, eventos_clave: 1, ingresos: 0 }, 'Doctums'));
  }
  return out;
}

test('el motor del piloto corre en Node y suma igual', () => {
  const m = crearMotor({ clientes, filas: filas(), narrativas: [], competidores: [] });
  const r = m.llamar('consultarWeb_', admin, {
    clientes: ['doctums'], plataformas: ['HubSpot'], dimensiones: [], metricas: ['mqls', 'negocios_ganados', 'valor_negocios'],
    periodo: 'personalizado', desde: '2026-11-01', hasta: '2026-11-30', comparar: 'ninguno'
  });
  const fila = r.filas[0];
  assert.deepEqual(fila.slice(-3), [4, 2, 2000]);
});

test('primera pasada anota los periodos de GA4 y la segunda usa los usuarios exactos', () => {
  const cfg = { clientes: ['doctums'], plataformas: ['Google Analytics'], dimensiones: [], metricas: ['usuarios_activos'],
    periodo: 'personalizado', desde: '2026-11-01', hasta: '2026-11-30', comparar: 'ninguno' };
  const m1 = crearMotor({ clientes, filas: filas(), narrativas: [], competidores: [] });
  const r1 = m1.llamar('consultarWeb_', admin, cfg);
  assert.equal(r1.filas[0].at(-1), 140); // suma de filas
  assert.ok(m1.pedidosGA4.has(claveGA4(['doctums'], '2026-11-01', '2026-11-30')));
  const m2 = crearMotor({ clientes, filas: filas(), narrativas: [], competidores: [] },
    { [claveGA4(['doctums'], '2026-11-01', '2026-11-30')]: { usuarios: 90, usuarios_activos: 95 } });
  assert.equal(m2.llamar('consultarWeb_', admin, cfg).filas[0].at(-1), 95);
});

test('scorecard y narrativas', () => {
  const m = crearMotor({ clientes, filas: filas(), narrativas: [], competidores: [] });
  const sc = m.llamar('scorecardWeb_', admin, { clientes: ['doctums'], plataformas: ['HubSpot'], metricas: ['mqls'], dimensiones: [], periodo: 'personalizado', desde: '2026-11-01', hasta: '2026-11-30', comparar: 'anterior' }, []);
  assert.ok(sc.general);
  m.llamar('guardarNarrativaWeb_', admin, { clientes: ['doctums'], periodo: 'personalizado', desde: '2026-11-01', hasta: '2026-11-30', vista: 'scorecard' }, 'resumen', 'Hola');
  assert.equal(m.narrativasEscritas.length, 1);
  assert.equal(m.narrativasEscritas[0].texto, 'Hola');
});
