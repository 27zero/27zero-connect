/**
 * 07_Consultas.gs — Constructor de consultas tipo Supermetrics
 *
 * Panel lateral (Consultas.html) donde se elige cliente, plataformas, fechas,
 * dimensiones y métricas. El resultado se escribe en una pestaña nueva.
 * Las consultas guardadas se vuelven a calcular solas cada día
 * (al final de construirUnificado), con las fechas relativas actualizadas.
 */

var HOJA_CONSULTAS_ = '_consultas';
var PLATAFORMA_PAGINAS_ = 'Google Analytics · Páginas';

var DIMENSIONES_ = {
  fecha:      { nombre: 'Fecha',          fn: function (r) { return r.fecha; } },
  semana:     { nombre: 'Semana (lunes)', fn: function (r) { return lunes_(r.fecha); } },
  mes:        { nombre: 'Mes',            fn: function (r) { return r.fecha.slice(0, 7); } },
  cliente:    { nombre: 'Cliente',        fn: function (r) { return r.cliente; } },
  plataforma: { nombre: 'Plataforma',     fn: function (r) { return r.plataforma; } },
  categoria:  { nombre: 'Categoría',      fn: function (r) { return r.categoria; } },
  canal:      { nombre: 'Canal',          fn: function (r) { return r.canal || '(sin canal)'; } },
  campana:    { nombre: 'Campaña',        fn: function (r) { return r.campana || '(sin campaña)'; } },
  fuente_medio: { nombre: 'Fuente / medio', fn: function (r) { return r.fuente_medio || '(sin dato)'; } },
  pagina:     { nombre: 'Página',         fn: function (r) { return r.pagina || '(sin página)'; } },
  tipo_negocio:  { nombre: 'Tipo de negocio',  fn: function (r) { return r.tipo_negocio || '(sin tipo)'; } },
  etapa_negocio: { nombre: 'Etapa del negocio', fn: function (r) { return r.etapa_negocio || '(sin etapa)'; } },
  moneda:     { nombre: 'Moneda',         fn: function (r) { return r.moneda || '—'; } }
};
var DIMS_TIEMPO_ = ['fecha', 'semana', 'mes'];

// tipo: n = número entero, d = dinero, p = porcentaje, r = razón, s = duración en segundos (se muestra como 1m 45s)
// nombre: nombre en el portal cuando se mezclan plataformas.
// por:    [nombre oficial en esa plataforma, nombre técnico en su API]. Si el resultado viene
//         de UNA sola plataforma, el portal muestra el nombre oficial de esa plataforma.
var GA_ = 'Google Analytics', GAP_ = 'Google Analytics · Páginas', ADS_ = 'Google Ads',
  LIA_ = 'LinkedIn Ads', LIO_ = 'LinkedIn', HS_ = 'HubSpot';
function por_(pares) { var o = {}; for (var i = 0; i < pares.length; i += 2) o[pares[i]] = pares[i + 1]; return o; }

var METRICAS_BASE_ = {
  impresiones: { nombre: 'Impresiones', tipo: 'n', grupo: 'Pauta y LinkedIn',
    por: por_([ADS_, ['Impresiones', 'metrics.impressions'], LIA_, ['Impresiones', 'impressions'], LIO_, ['Impresiones', 'impressionCount']]) },
  clics: { nombre: 'Clics', tipo: 'n', grupo: 'Pauta y LinkedIn',
    por: por_([ADS_, ['Clics', 'metrics.clicks'], LIA_, ['Clics', 'clicks'], LIO_, ['Clics', 'clickCount']]) },
  inversion: { nombre: 'Inversión', tipo: 'd', grupo: 'Pauta y LinkedIn',
    por: por_([ADS_, ['Costo', 'metrics.cost_micros'], LIA_, ['Gasto total', 'costInLocalCurrency']]) },
  conversiones: { nombre: 'Conversiones', tipo: 'r', grupo: 'Pauta y LinkedIn',
    por: por_([ADS_, ['Conversiones', 'metrics.conversions'], LIA_, ['Conversiones', 'externalWebsiteConversions'], GA_, ['Eventos clave', 'keyEvents']]) },
  valor_conversiones: { nombre: 'Valor de conversiones', tipo: 'd', grupo: 'Pauta y LinkedIn',
    por: por_([ADS_, ['Valor de conv.', 'metrics.conversions_value'], GA_, ['Ingresos totales', 'totalRevenue']]) },
  interacciones: { nombre: 'Interacciones', tipo: 'n', grupo: 'Pauta y LinkedIn',
    por: por_([LIA_, ['Interacciones', 'totalEngagements'], LIO_, ['Interacciones (reacciones + comentarios + compartidos + clics)', 'likeCount + commentCount + shareCount + clickCount']]) },
  seguidores_nuevos: { nombre: 'Nuevos seguidores', tipo: 'n', grupo: 'Pauta y LinkedIn',
    por: por_([LIO_, ['Nuevos seguidores', 'organicFollowerGain + paidFollowerGain']]) },
  // Un total acumulado no se suma día a día: se toma el valor del último día del periodo.
  seguidores_totales: { nombre: 'Seguidores totales', tipo: 'n', grupo: 'Pauta y LinkedIn', agregacion: 'ultimo',
    formula: 'Valor al último día del periodo', por: por_([LIO_, ['Seguidores totales', 'networkSizes · firstDegreeSize']]) },
  vistas_pagina_li: { nombre: 'Vistas de la página', tipo: 'n', grupo: 'Pauta y LinkedIn',
    por: por_([LIO_, ['Vistas de página', 'organizationPageStatistics · allPageViews.pageViews']]) },
  visitantes_unicos_li: { nombre: 'Visitantes únicos', tipo: 'n', grupo: 'Pauta y LinkedIn',
    por: por_([LIO_, ['Visitantes únicos', 'organizationPageStatistics · allPageViews.uniquePageViews']]) },

  sesiones: { nombre: 'Sesiones', tipo: 'n', grupo: 'Sitio web (GA4)', por: por_([GA_, ['Sesiones', 'sessions'], GAP_, ['Sesiones (que vieron la página)', 'sessions']]) },
  usuarios_activos: { nombre: 'Usuarios activos', tipo: 'n', grupo: 'Sitio web (GA4)',
    por: por_([GA_, ['Usuarios activos', 'activeUsers'], GAP_, ['Usuarios activos', 'activeUsers']]) },
  usuarios: { nombre: 'Total de usuarios', tipo: 'n', grupo: 'Sitio web (GA4)', por: por_([GA_, ['Total de usuarios', 'totalUsers']]) },
  vistas: { nombre: 'Vistas', tipo: 'n', grupo: 'Sitio web (GA4)',
    por: por_([GA_, ['Vistas', 'screenPageViews'], GAP_, ['Vistas', 'screenPageViews']]) },
  sesiones_comprometidas: { nombre: 'Sesiones con interacción', tipo: 'n', grupo: 'Sitio web (GA4)',
    por: por_([GA_, ['Sesiones con interacción', 'engagedSessions'], GAP_, ['Sesiones con interacción', 'engagedSessions']]) },
  tiempo_interaccion_seg: { nombre: 'Duración de la interacción del usuario', tipo: 's', grupo: 'Sitio web (GA4)',
    por: por_([GA_, ['Duración de la interacción del usuario', 'userEngagementDuration'], GAP_, ['Duración de la interacción del usuario', 'userEngagementDuration']]) },

  mqls: { nombre: 'MQLs', tipo: 'n', grupo: 'CRM (HubSpot)',
    por: por_([HS_, ['MQLs', 'contacts · hs_v2_date_entered_marketingqualifiedlead']]) },
  leads: { nombre: 'Leads', tipo: 'n', grupo: 'CRM (HubSpot)',
    por: por_([HS_, ['Contactos creados', 'contacts · createdate'], LIA_, ['Clientes potenciales', 'oneClickLeads']]) },
  negocios_creados: { nombre: 'Negocios creados', tipo: 'n', grupo: 'CRM (HubSpot)', por: por_([HS_, ['Negocios creados', 'deals · createdate']]) },
  negocios_ganados: { nombre: 'Negocios ganados', tipo: 'n', grupo: 'CRM (HubSpot)', por: por_([HS_, ['Negocios cerrados ganados', 'deals · hs_is_closed_won + closedate']]) },
  valor_negocios: { nombre: 'Importe de negocios ganados', tipo: 'd', grupo: 'CRM (HubSpot)', por: por_([HS_, ['Importe de negocios ganados', 'deals · amount']]) },
  negocios_perdidos: { nombre: 'Negocios perdidos', tipo: 'n', grupo: 'CRM (HubSpot)', por: por_([HS_, ['Negocios cerrados perdidos', 'deals · hs_is_closed_lost + closedate']]) },
  negocios_cierre: { nombre: 'Negocios con cierre en el periodo', tipo: 'n', grupo: 'CRM (HubSpot)', por: por_([HS_, ['Negocios con cierre en el periodo', 'deals · closedate (todas las etapas)']]) },
  valor_negocios_cierre: { nombre: 'Importe de negocios con cierre en el periodo', tipo: 'd', grupo: 'CRM (HubSpot)', por: por_([HS_, ['Importe de negocios con cierre en el periodo', 'deals · amount + closedate (todas las etapas)']]) }
};

var METRICAS_CALC_ = {
  ctr: { nombre: 'CTR', tipo: 'p', grupo: 'Pauta y LinkedIn', formula: 'Clics / Impresiones',
    por: por_([ADS_, ['CTR', 'metrics.ctr'], LIA_, ['CTR', 'clicks / impressions'], LIO_, ['CTR', 'clickCount / impressionCount']]),
    fn: function (s) { return div_(s.clics, s.impresiones); } },
  cpc: { nombre: 'CPC', tipo: 'd', grupo: 'Pauta y LinkedIn', formula: 'Inversión / Clics',
    por: por_([ADS_, ['CPC prom.', 'metrics.average_cpc'], LIA_, ['CPC promedio', 'costInLocalCurrency / clicks']]),
    fn: function (s) { return costo_(s.inversion, s.clics); } },
  cpm: { nombre: 'CPM', tipo: 'd', grupo: 'Pauta y LinkedIn', formula: 'Inversión / Impresiones × 1000',
    por: por_([ADS_, ['CPM prom.', 'metrics.average_cpm'], LIA_, ['CPM promedio', 'costInLocalCurrency / impressions × 1000']]),
    fn: function (s) { var v = costo_(s.inversion, s.impresiones); return v === '' ? '' : v * 1000; } },
  tasa_conversion: { nombre: 'Tasa de conversión', tipo: 'p', grupo: 'Pauta y LinkedIn', formula: 'Conversiones / Clics',
    por: por_([ADS_, ['Tasa de conv.', 'metrics.conversions_from_interactions_rate'], LIA_, ['Tasa de conversión', 'externalWebsiteConversions / clicks']]),
    fn: function (s) { return div_(s.conversiones, s.clics); } },
  cpa: { nombre: 'Costo por conversión', tipo: 'd', grupo: 'Pauta y LinkedIn', formula: 'Inversión / Conversiones',
    por: por_([ADS_, ['Costo/conv.', 'metrics.cost_per_conversion'], LIA_, ['Costo por conversión', 'costInLocalCurrency / externalWebsiteConversions']]),
    fn: function (s) { return costo_(s.inversion, s.conversiones); } },
  cpl: { nombre: 'Costo por lead', tipo: 'd', grupo: 'Pauta y LinkedIn', formula: 'Inversión / Leads',
    por: por_([LIA_, ['Costo por cliente potencial', 'costInLocalCurrency / oneClickLeads']]),
    fn: function (s) { return costo_(s.inversion, s.leads); } },
  roas: { nombre: 'ROAS', tipo: 'r', grupo: 'Pauta y LinkedIn', formula: 'Valor de conversiones / Inversión',
    por: por_([ADS_, ['Valor de conv./costo', 'metrics.conversions_value / metrics.cost_micros']]),
    fn: function (s) { return div_(s.valor_conversiones, s.inversion); } },
  tasa_interaccion: { nombre: 'Tasa de interacción', tipo: 'p', grupo: 'Pauta y LinkedIn', formula: 'Interacciones / Impresiones',
    por: por_([LIA_, ['Tasa de interacción', 'totalEngagements / impressions'], LIO_, ['Tasa de interacción', 'engagement']]),
    fn: function (s) { return div_(s.interacciones, s.impresiones); } },

  tasa_rebote: { nombre: 'Porcentaje de rebote', tipo: 'p', grupo: 'Sitio web (GA4)', formula: '1 − Sesiones con interacción / Sesiones',
    por: por_([GA_, ['Porcentaje de rebote', 'bounceRate'], GAP_, ['Porcentaje de rebote', 'bounceRate (por ruta de página)']]),
    fn: function (s) { var v = div_(s.sesiones_comprometidas, s.sesiones); return v === '' ? '' : 1 - v; } },
  tasa_participacion: { nombre: 'Porcentaje de interacciones', tipo: 'p', grupo: 'Sitio web (GA4)', formula: 'Sesiones con interacción / Sesiones',
    por: por_([GA_, ['Porcentaje de interacciones', 'engagementRate']]),
    fn: function (s) { return div_(s.sesiones_comprometidas, s.sesiones); } },
  tiempo_prom_sesion: { nombre: 'Tiempo de interacción medio por sesión', tipo: 's', grupo: 'Sitio web (GA4)', formula: 'Duración de la interacción / Sesiones',
    por: por_([GA_, ['Tiempo de interacción medio por sesión', 'userEngagementDuration / sessions']]),
    fn: function (s) { return div_(s.tiempo_interaccion_seg, s.sesiones); } },
  tiempo_prom_usuario: { nombre: 'Tiempo de interacción medio por usuario activo', tipo: 's', grupo: 'Sitio web (GA4)', formula: 'Duración de la interacción / Usuarios activos',
    por: por_([GA_, ['Tiempo de interacción medio por usuario activo', 'userEngagementDuration / activeUsers'], GAP_, ['Tiempo de interacción medio por usuario activo', 'userEngagementDuration / activeUsers']]),
    fn: function (s) { return div_(s.tiempo_interaccion_seg, s.usuarios_activos); } },
  vistas_por_sesion: { nombre: 'Vistas por sesión', tipo: 'r', grupo: 'Sitio web (GA4)', formula: 'Vistas / Sesiones',
    por: por_([GA_, ['Vistas por sesión', 'screenPageViewsPerSession']]),
    fn: function (s) { return div_(s.vistas, s.sesiones); } },

  tasa_cierre: { nombre: 'Tasa de cierre (win rate)', tipo: 'p', grupo: 'CRM (HubSpot)', formula: 'Ganados / (Ganados + Perdidos)',
    por: por_([HS_, ['Tasa de cierre', 'hs_is_closed_won / (hs_is_closed_won + hs_is_closed_lost)']]),
    fn: function (s) { return div_(s.negocios_ganados, num_(s.negocios_ganados) + num_(s.negocios_perdidos)); } },
  costo_por_negocio: { nombre: 'Costo por negocio ganado', tipo: 'd', grupo: 'CRM (HubSpot)', formula: 'Inversión (Ads) / Negocios ganados (HubSpot)',
    por: {}, fn: function (s) { return costo_(s.inversion, s.negocios_ganados); } }
};

/** Texto de ayuda: cómo se llama esta métrica en cada plataforma y su nombre técnico. */
function ayudaMetrica_(id) {
  var d = METRICAS_BASE_[id] || METRICAS_CALC_[id];
  var partes = Object.keys(d.por || {}).map(function (p) { return p + ': ' + d.por[p][0] + ' (' + d.por[p][1] + ')'; });
  if (d.formula) partes.push('Cálculo: ' + d.formula + ', sobre los totales');
  return partes.join(' · ');
}

/** Nombre a mostrar: el oficial de la plataforma si el resultado viene de una sola. */
function nombreMetrica_(id, plataformas) {
  var d = METRICAS_BASE_[id] || METRICAS_CALC_[id];
  if (plataformas.length === 1 && d.por && d.por[plataformas[0]]) return d.por[plataformas[0]][0];
  return d.nombre;
}

var PERIODOS_ = {
  ayer: 'Ayer', ultimos_7: 'Últimos 7 días', ultimos_30: 'Últimos 30 días', ultimos_90: 'Últimos 90 días',
  este_mes: 'Este mes', mes_pasado: 'Mes pasado', este_anio: 'Este año', anio_pasado: 'Año pasado',
  ultimos_12m: 'Últimos 12 meses', ultimos_24m: 'Últimos 24 meses', personalizado: 'Personalizado'
};

function div_(a, b) { return b ? a / b : ''; }
/** Costos: vacío si no hubo inversión (p. ej. filas de HubSpot o GA4), para no mostrar un costo de 0. */
function costo_(inv, b) { return inv ? div_(inv, b) : ''; }

/* ================== Panel ================== */

function abrirConsultas() {
  var html = HtmlService.createHtmlOutputFromFile('Consultas').setTitle('27zero · Consultas');
  SpreadsheetApp.getUi().showSidebar(html);
}

/** Opciones para llenar el panel. */
function getOpcionesConsulta() {
  var clientes = [];
  var sh = SpreadsheetApp.getActive().getSheetByName(HOJAS.CLIENTES);
  if (sh && sh.getLastRow() > 1) {
    sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues().forEach(function (r) {
      if (r[0] !== '') clientes.push({ id: String(r[0]), nombre: String(r[1] || r[0]) });
    });
  }
  var rango = { min: '', max: '' };
  var cache = null, claveRango = 'rango_' + versionDatos_();
  try { cache = CacheService.getScriptCache(); var r0 = cache.get(claveRango); if (r0) rango = JSON.parse(r0); } catch (e) { cache = null; }
  if (!rango.min) {
    var su = SpreadsheetApp.getActive().getSheetByName(HOJAS.UNIFICADO);
    if (su && su.getLastRow() > 1) {
      var fechas = su.getRange(2, 1, su.getLastRow() - 1, 1).getValues().map(function (r) { return fechaClave_(r[0]); }).filter(String).sort();
      rango = { min: fechas[0], max: fechas[fechas.length - 1] };
      if (cache) try { cache.put(claveRango, JSON.stringify(rango), 21600); } catch (e) { /* sin caché */ }
    }
  }
  var dims = Object.keys(DIMENSIONES_).map(function (k) { return { id: k, nombre: DIMENSIONES_[k].nombre }; });
  var base = Object.keys(METRICAS_BASE_).map(function (k) { return { id: k, nombre: METRICAS_BASE_[k].nombre, grupo: METRICAS_BASE_[k].grupo, ayuda: ayudaMetrica_(k) }; });
  var calc = Object.keys(METRICAS_CALC_).map(function (k) { return { id: k, nombre: METRICAS_CALC_[k].nombre, grupo: METRICAS_CALC_[k].grupo, ayuda: ayudaMetrica_(k), calculada: true }; });
  var periodos = Object.keys(PERIODOS_).map(function (k) { return { id: k, nombre: PERIODOS_[k] }; });
  return {
    clientes: clientes,
    plataformas: ['Google Analytics', PLATAFORMA_PAGINAS_, 'Google Ads', 'LinkedIn Ads', 'LinkedIn', 'HubSpot'],
    dimensiones: dims, metricasBase: base, metricasCalc: calc, periodos: periodos,
    rangoDatos: rango, guardadas: listarConsultas_()
  };
}

/* ================== Ejecución ================== */

/** Ejecuta una consulta desde el panel. Devuelve un resumen para mostrar. */
function ejecutarConsulta(cfg) {
  validarCfg_(cfg);
  var res = calcularConsulta_(cfg);
  var nombreHoja = escribirConsulta_(cfg, res);
  guardarConsulta_(cfg);
  SpreadsheetApp.getActive().getSheetByName(nombreHoja).activate();
  return { hoja: nombreHoja, filas: res.filas.length, periodo: res.periodo.inicio + ' a ' + res.periodo.fin, avisos: res.avisos };
}

function refrescarConsulta(nombre) {
  var cfg = leerConsultas_()[nombre];
  if (!cfg) throw new Error('No existe la consulta "' + nombre + '".');
  var res = calcularConsulta_(cfg);
  escribirConsulta_(cfg, res);
  guardarConsulta_(cfg);
  return { hoja: cfg.nombre, filas: res.filas.length, periodo: res.periodo.inicio + ' a ' + res.periodo.fin, avisos: res.avisos };
}

function eliminarConsulta(nombre, borrarPestana) {
  var todas = leerConsultas_();
  delete todas[nombre];
  escribirConsultas_(todas);
  if (borrarPestana) {
    var sh = SpreadsheetApp.getActive().getSheetByName(nombre);
    if (sh) SpreadsheetApp.getActive().deleteSheet(sh);
  }
  return listarConsultas_();
}

/** Se llama al final de construirUnificado: refresca las consultas con autoactualizar. */
function refrescarConsultasGuardadas_() {
  var todas = leerConsultas_();
  Object.keys(todas).forEach(function (n) {
    if (!todas[n].autoActualizar) return;
    try {
      var res = calcularConsulta_(todas[n]);
      escribirConsulta_(todas[n], res);
      log_('Consulta', n, 'OK', res.filas.length, '');
    } catch (e) {
      log_('Consulta', n, 'ERROR', 0, e.message);
    }
  });
}

function validarCfg_(cfg) {
  if (!cfg || !cfg.nombre) throw new Error('Ponle un nombre a la consulta.');
  cfg.nombre = String(cfg.nombre).replace(/[\[\]\*\?\/\\:]/g, ' ').trim().slice(0, 90);
  var reservadas = Object.keys(HOJAS).map(function (k) { return HOJAS[k]; }).concat(['LEEME', 'diccionario', HOJA_CONSULTAS_]);
  if (reservadas.indexOf(cfg.nombre) !== -1) throw new Error('Ese nombre es de una pestaña del sistema. Usa otro.');
  if (!cfg.metricas || !cfg.metricas.length) throw new Error('Elige al menos una métrica.');
  if (cfg.periodo === 'personalizado' && (!cfg.desde || !cfg.hasta || cfg.desde > cfg.hasta)) throw new Error('Revisa las fechas personalizadas.');
}

/* ---------- Periodos ---------- */

function resolverPeriodo_(cfg) {
  var hoy = Utilities.formatDate(new Date(), tz_(), 'yyyy-MM-dd').split('-').map(Number);
  var y = hoy[0], m = hoy[1] - 1, d = hoy[2];
  var ayer = Date.UTC(y, m, d) - DIA_MS_;
  var ini, fin = ayer;
  switch (cfg.periodo) {
    case 'ayer': ini = ayer; break;
    case 'ultimos_7': ini = ayer - 6 * DIA_MS_; break;
    case 'ultimos_90': ini = ayer - 89 * DIA_MS_; break;
    case 'este_mes': ini = Date.UTC(y, m, 1); break;
    case 'mes_pasado': ini = Date.UTC(y, m - 1, 1); fin = Date.UTC(y, m, 1) - DIA_MS_; break;
    case 'este_anio': ini = Date.UTC(y, 0, 1); break;
    case 'anio_pasado': ini = Date.UTC(y - 1, 0, 1); fin = Date.UTC(y, 0, 1) - DIA_MS_; break;
    case 'ultimos_12m': ini = Date.UTC(y - 1, m, d); break;
    case 'ultimos_24m': ini = Date.UTC(y - 2, m, d); break;
    case 'personalizado':
      var a = cfg.desde.split('-').map(Number), b = cfg.hasta.split('-').map(Number);
      ini = Date.UTC(a[0], a[1] - 1, a[2]); fin = Date.UTC(b[0], b[1] - 1, b[2]); break;
    default: ini = ayer - 29 * DIA_MS_; // ultimos_30
  }
  if (ini > fin) ini = fin;
  return { inicio: isoUTC_(ini), fin: isoUTC_(fin), iniMs: ini, finMs: fin };
}

function periodoComparacion_(p, modo) {
  if (modo === 'anterior') {
    var largo = p.finMs - p.iniMs + DIA_MS_;
    return { inicio: isoUTC_(p.iniMs - largo), fin: isoUTC_(p.finMs - largo) };
  }
  if (modo === 'anio' || modo === 'anio2') {
    var n = modo === 'anio2' ? 2 : 1;
    var menosAnio = function (ms) { var x = new Date(ms); return Date.UTC(x.getUTCFullYear() - n, x.getUTCMonth(), x.getUTCDate()); };
    return { inicio: isoUTC_(menosAnio(p.iniMs)), fin: isoUTC_(menosAnio(p.finMs)) };
  }
  return null;
}

function lunes_(fecha) {
  var p = fecha.split('-').map(Number);
  var ms = Date.UTC(p[0], p[1] - 1, p[2]);
  var dia = new Date(ms).getUTCDay(); // 0 = domingo
  return isoUTC_(ms - ((dia + 6) % 7) * DIA_MS_);
}

/* ---------- Cálculo ---------- */

var UNIFICADO_EN_MEMORIA_ = null;
/** Lee datos_unificados una sola vez por ejecución (el resumen mensual hace varias consultas seguidas). */
function leerUnificado_() {
  if (UNIFICADO_EN_MEMORIA_) return UNIFICADO_EN_MEMORIA_;
  var sh = SpreadsheetApp.getActive().getSheetByName(HOJAS.UNIFICADO);
  if (!sh || sh.getLastRow() < 2) return [];
  var enc = ENCABEZADOS[HOJAS.UNIFICADO];
  UNIFICADO_EN_MEMORIA_ = sh.getRange(2, 1, sh.getLastRow() - 1, enc.length).getValues().map(function (r) {
    var o = {};
    enc.forEach(function (h, i) { o[h] = r[i]; });
    o.fecha = fechaClave_(o.fecha);
    o.cliente_id = String(o.cliente_id);
    return o;
  });
  return UNIFICADO_EN_MEMORIA_;
}

/** Cambia cada vez que se reconstruye datos_unificados: sirve para invalidar la caché del portal. */
function versionDatos_() {
  try { return PropertiesService.getScriptProperties().getProperty('DATOS_VERSION') || 'v0'; } catch (e) { return 'v0'; }
}

function sumasVacias_() {
  var s = {};
  Object.keys(METRICAS_BASE_).forEach(function (k) { s[k] = 0; });
  return s;
}

function agregar_(filas, dims) {
  var grupos = {}, orden = [];
  filas.forEach(function (r) {
    var claves = dims.map(function (d) { return String(DIMENSIONES_[d].fn(r)); });
    var k = claves.join('\u0001');
    if (!grupos[k]) { grupos[k] = { claves: claves, s: sumasVacias_(), ult: {} }; orden.push(k); }
    var g = grupos[k];
    Object.keys(METRICAS_BASE_).forEach(function (m) {
      if (METRICAS_BASE_[m].agregacion !== 'ultimo') { g.s[m] += num_(r[m]); return; }
      // Métricas de saldo (ej. seguidores totales): vale el último día con dato; si hay varios clientes ese día, se suman.
      if (r[m] === '' || r[m] === null || r[m] === undefined) return;
      var u = g.ult[m];
      if (!u || r.fecha > u.fecha) g.ult[m] = { fecha: r.fecha, valor: num_(r[m]) };
      else if (r.fecha === u.fecha) u.valor += num_(r[m]);
    });
  });
  orden.forEach(function (k) {
    var g = grupos[k];
    Object.keys(g.ult).forEach(function (m) { g.s[m] = g.ult[m].valor; });
  });
  return { grupos: grupos, orden: orden };
}

function valorMetrica_(m, s) {
  if (METRICAS_BASE_[m]) return s[m];
  return METRICAS_CALC_[m].fn(s);
}

function calcularConsulta_(cfg) {
  var avisos = [];
  var periodo = resolverPeriodo_(cfg);
  var comp = periodoComparacion_(periodo, cfg.comparar);
  var dims = (cfg.dimensiones || []).filter(function (d) { return DIMENSIONES_[d]; });
  var metricas = cfg.metricas.filter(function (m) { return METRICAS_BASE_[m] || METRICAS_CALC_[m]; });

  if (comp && dims.some(function (d) { return DIMS_TIEMPO_.indexOf(d) !== -1; })) {
    avisos.push('La comparación solo se aplica sin dimensiones de tiempo; se mostró sin comparar.');
    comp = null;
  }

  var clientes = cfg.clientes || [], plataformas = cfg.plataformas || [];
  var filtro = String(cfg.filtroCampana || '').toLowerCase().trim();
  var todas = leerUnificado_().filter(function (r) {
    if (clientes.length && clientes.indexOf(r.cliente_id) === -1) return false;
    if (plataformas.length && plataformas.indexOf(r.plataforma) === -1) return false;
    // Las páginas son una vista distinta del mismo tráfico: solo entran si se eligen a propósito.
    if (!plataformas.length && r.plataforma === PLATAFORMA_PAGINAS_) return false;
    if (filtro && (String(r.campana) + ' ' + String(r.pagina)).toLowerCase().indexOf(filtro) === -1) return false;
    return true;
  });
  var actual = todas.filter(function (r) { return r.fecha >= periodo.inicio && r.fecha <= periodo.fin; });
  // Periodos largos: avisa si se piden fechas anteriores a la historia cargada.
  var primeraFecha = todas.reduce(function (min, r) { return !min || r.fecha < min ? r.fecha : min; }, '');
  if (primeraFecha && comp && comp.inicio < primeraFecha) {
    avisos.push('Solo hay datos desde ' + primeraFecha + ': el periodo de comparación (' + comp.inicio + ' a ' + comp.fin + ') está incompleto y la variación puede no ser real.');
  } else if (primeraFecha && periodo.inicio < primeraFecha) {
    avisos.push('Solo hay datos desde ' + primeraFecha + ': el periodo pedido empieza antes, así que los totales cubren menos días.');
  }
  var previo = comp ? todas.filter(function (r) { return r.fecha >= comp.inicio && r.fecha <= comp.fin; }) : [];

  // Si hay métricas de dinero y más de una moneda, se separa por moneda para no sumar peras con manzanas.
  var usaDinero = metricas.some(function (m) { return (METRICAS_BASE_[m] || METRICAS_CALC_[m]).tipo === 'd'; });
  var monedas = {};
  actual.forEach(function (r) { if (r.moneda && num_(r.inversion)) monedas[r.moneda] = true; });
  if (usaDinero && Object.keys(monedas).length > 1 && dims.indexOf('moneda') === -1) {
    dims.push('moneda');
    avisos.push('Hay inversión en varias monedas (' + Object.keys(monedas).join(', ') + '): se agregó la dimensión Moneda.');
  }

  // Conversiones: cada plataforma usa su propia atribución, así que no se suman entre plataformas.
  var METRICAS_CONV = ['conversiones', 'valor_conversiones', 'cpa', 'tasa_conversion', 'roas'];
  var usaConv = metricas.some(function (m) { return METRICAS_CONV.indexOf(m) !== -1; });
  var platConv = {};
  actual.forEach(function (r) { if (num_(r.conversiones)) platConv[r.plataforma] = true; });
  var variasPlatConv = usaConv && Object.keys(platConv).length > 1;
  if (variasPlatConv && dims.indexOf('plataforma') === -1) {
    dims.push('plataforma');
    avisos.push('Las conversiones vienen de varias plataformas (' + Object.keys(platConv).join(', ') + '), cada una con su propia atribución: se separó por Plataforma.');
  }
  if (variasPlatConv) avisos.push('El total de conversiones no suma plataformas distintas; compáralas fila por fila.');

  if (plataformas.indexOf('Google Analytics') !== -1 && plataformas.indexOf(PLATAFORMA_PAGINAS_) !== -1 &&
      metricas.some(function (m) { return ['vistas', 'usuarios_activos', 'tiempo_interaccion_seg'].indexOf(m) !== -1; })) {
    avisos.push('Elegiste Google Analytics y Google Analytics · Páginas juntas: las vistas y el tiempo se cuentan en las dos. Usa una sola.');
  }

  var aggA = agregar_(actual, dims);
  var aggP = comp ? agregar_(previo, dims) : null;

  // Usuarios: el total del periodo se pide exacto a GA4 (no se puede sumar día a día).
  var METRICAS_USUARIOS = ['usuarios', 'usuarios_activos', 'tiempo_prom_usuario'];
  var exA = null, exP = null;
  var incluyeGA4 = !plataformas.length || plataformas.indexOf('Google Analytics') !== -1 || plataformas.indexOf(PLATAFORMA_PAGINAS_) !== -1;
  if (incluyeGA4 && !filtro && typeof usuariosExactosGA4_ === 'function' &&
      metricas.some(function (m) { return METRICAS_USUARIOS.indexOf(m) !== -1; })) {
    exA = usuariosExactosGA4_(clientes, periodo.inicio, periodo.fin);
    if (comp) exP = usuariosExactosGA4_(clientes, comp.inicio, comp.fin);
  }
  function aplicarExactos(g, ex) { if (g && ex) { g.s.usuarios = ex.usuarios; g.s.usuarios_activos = ex.usuarios_activos; } }
  if (!dims.length) { aplicarExactos(aggA.grupos[''], exA); if (aggP) aplicarExactos(aggP.grupos[''], exP); }

  var filas = aggA.orden.map(function (k) {
    var g = aggA.grupos[k];
    var fila = g.claves.slice();
    metricas.forEach(function (m) {
      var v = valorMetrica_(m, g.s);
      fila.push(v);
      if (comp) {
        var gp = aggP.grupos[k];
        var vp = gp ? valorMetrica_(m, gp.s) : '';
        fila.push(vp);
        fila.push(vp === '' || vp === 0 || v === '' ? '' : (v - vp) / Math.abs(vp));
      }
    });
    return fila;
  });

  var esTiempo = dims.length && DIMS_TIEMPO_.indexOf(dims[0]) !== -1;
  var nd = dims.length;
  filas.sort(function (a, b) {
    if (esTiempo) return String(a[0]).localeCompare(String(b[0]));
    return num_(b[nd]) - num_(a[nd]);
  });

  // Fila de totales (las razones se recalculan sobre las sumas, no se promedian)
  var totA = agregar_(actual, []).grupos[''];
  var totP = comp ? agregar_(previo, []).grupos[''] : null;
  aplicarExactos(totA, exA); aplicarExactos(totP, exP);
  if (exA && dims.length) avisos.push('Usuarios: el total es el valor exacto de GA4 para el periodo. Las filas suman días o canales, así que pueden dar más que el total.');
  var total = ['Total'].concat(dims.slice(1).map(function () { return ''; }));
  // Sin dimensiones, la única fila ya es el total.
  var variasMonedas = Object.keys(monedas).length > 1;
  if (nd) metricas.forEach(function (m) {
    var v = totA ? valorMetrica_(m, totA.s) : 0;
    var esConv = variasPlatConv && METRICAS_CONV.indexOf(m) !== -1;
    if (esConv || (variasMonedas && (METRICAS_BASE_[m] || METRICAS_CALC_[m]).tipo === 'd')) {
      total.push(''); if (comp) { total.push(''); total.push(''); }
      return; // no se suman monedas distintas
    }
    total.push(v);
    if (comp) {
      var vp = totP ? valorMetrica_(m, totP.s) : '';
      total.push(vp);
      total.push(vp === '' || vp === 0 || v === '' ? '' : (v - vp) / Math.abs(vp));
    }
  });
  if (!nd) total = [];

  var platsEnDatos = {};
  actual.forEach(function (r) { platsEnDatos[r.plataforma] = true; });
  platsEnDatos = Object.keys(platsEnDatos);
  var encabezado = dims.map(function (d) { return DIMENSIONES_[d].nombre; });
  var tipos = dims.map(function () { return 't'; });
  metricas.forEach(function (m) {
    var def = METRICAS_BASE_[m] || METRICAS_CALC_[m];
    var nombre = nombreMetrica_(m, platsEnDatos);
    encabezado.push(nombre); tipos.push(def.tipo);
    if (comp) { encabezado.push(nombre + ' (anterior)'); tipos.push(def.tipo); encabezado.push('Δ ' + nombre); tipos.push('p'); }
  });

  if (!actual.length) avisos.push('No hay datos para esos filtros en el periodo ' + periodo.inicio + ' a ' + periodo.fin + '.');
  return { encabezado: encabezado, tipos: tipos, filas: filas, total: total, periodo: periodo, comp: comp, avisos: avisos };
}

/* ---------- Escritura ---------- */

function escribirConsulta_(cfg, res) {
  var ss = SpreadsheetApp.getActive();
  var sh = ss.getSheetByName(cfg.nombre) || ss.insertSheet(cfg.nombre);
  sh.clear();
  var n = res.encabezado.length;
  var datos = [res.encabezado].concat(res.filas.map(function (f) {
    return f.map(function (v) { return (typeof v === 'string' && /^[=+\-@]/.test(v)) ? "'" + v : v; });
  }));
  if (res.total.length) datos.push(res.total.slice());

  sh.getRange(1, 1, 1, n).setFontWeight('bold').setBackground('#3E128C').setFontColor('#FFFFFF');
  sh.setFrozenRows(1);
  if (res.total.length) sh.getRange(datos.length, 1, 1, n).setFontWeight('bold').setBackground('#F4F0FC');
  var formatos = { n: '#,##0', d: '#,##0.00', p: '0.0%', r: '#,##0.00', s: '[m]"m "ss"s"', t: '@' };
  // Duraciones: Sheets las entiende como fracción de día; se convierten los segundos para mostrar 1m 45s.
  res.tipos.forEach(function (t, i) {
    if (t !== 's') return;
    for (var f = 1; f < datos.length; f++) if (typeof datos[f][i] === 'number') datos[f][i] = datos[f][i] / 86400;
  });
  sh.getRange(1, 1, datos.length, n).setValues(datos);
  res.tipos.forEach(function (t, i) {
    if (datos.length > 1 && t !== 't') sh.getRange(2, i + 1, datos.length - 1, 1).setNumberFormat(formatos[t]);
  });
  sh.autoResizeColumns(1, n);

  var nota = 'Consulta: ' + cfg.nombre +
    '\nPeriodo: ' + (PERIODOS_[cfg.periodo] || cfg.periodo) + ' (' + res.periodo.inicio + ' a ' + res.periodo.fin + ')' +
    (res.comp ? '\nComparado con: ' + res.comp.inicio + ' a ' + res.comp.fin : '') +
    '\nClientes: ' + ((cfg.clientes || []).join(', ') || 'todos') +
    '\nPlataformas: ' + ((cfg.plataformas || []).join(', ') || 'todas') +
    (cfg.filtroCampana ? '\nCampaña contiene: ' + cfg.filtroCampana : '') +
    '\nActualizada: ' + Utilities.formatDate(new Date(), tz_(), 'yyyy-MM-dd HH:mm') +
    (cfg.autoActualizar ? ' · se actualiza sola cada día' : '') +
    (res.avisos.length ? '\n\n' + res.avisos.join('\n') : '');
  sh.getRange(1, 1).setNote(nota);
  return cfg.nombre;
}

/* ---------- Consultas guardadas ---------- */

function hojaConsultas_() {
  var ss = SpreadsheetApp.getActive();
  var sh = ss.getSheetByName(HOJA_CONSULTAS_);
  if (!sh) {
    sh = ss.insertSheet(HOJA_CONSULTAS_);
    sh.getRange(1, 1, 1, 3).setValues([['nombre', 'configuracion', 'actualizada']]).setFontWeight('bold');
    sh.hideSheet();
  }
  return sh;
}

function leerConsultas_() {
  var sh = hojaConsultas_();
  var o = {};
  if (sh.getLastRow() > 1) {
    sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues().forEach(function (r) {
      if (r[0]) { try { o[r[0]] = JSON.parse(r[1]); } catch (e) { /* fila dañada: se ignora */ } }
    });
  }
  return o;
}

function escribirConsultas_(todas) {
  var sh = hojaConsultas_();
  if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, 3).clearContent();
  var filas = Object.keys(todas).map(function (k) { return [k, JSON.stringify(todas[k]), todas[k]._actualizada || '']; });
  if (filas.length) sh.getRange(2, 1, filas.length, 3).setValues(filas);
}

function guardarConsulta_(cfg) {
  var todas = leerConsultas_();
  cfg._actualizada = Utilities.formatDate(new Date(), tz_(), 'yyyy-MM-dd HH:mm');
  todas[cfg.nombre] = cfg;
  escribirConsultas_(todas);
}

function listarConsultas_() {
  var todas = leerConsultas_();
  return Object.keys(todas).map(function (k) {
    var c = todas[k];
    return { nombre: k, periodo: PERIODOS_[c.periodo] || c.periodo, auto: !!c.autoActualizar, actualizada: c._actualizada || '', cfg: c };
  });
}
