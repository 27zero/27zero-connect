/**
 * ============================================================
 *  27zero · Piloto de datos de marketing en Google Sheets
 *  00_Config.gs — nombres de hojas, columnas, menú y credenciales
 * ============================================================
 *
 *  Fuentes: GA4, Google Ads (script aparte en Google Ads),
 *           LinkedIn Ads, LinkedIn página (orgánico), HubSpot.
 *
 *  Las credenciales NUNCA se escriben en la hoja: se guardan en
 *  las Propiedades del script (menú 27zero Datos › Credenciales).
 */

var HOJAS = {
  CLIENTES: 'config_clientes',
  GENERAL: 'config_general',
  GA4: 'raw_ga4',
  GA4_PAGINAS: 'raw_ga4_paginas',
  GADS: 'raw_google_ads',
  LI_ADS: 'raw_linkedin_ads',
  LI_ORG: 'raw_linkedin_org',
  HUBSPOT: 'raw_hubspot',
  UNIFICADO: 'datos_unificados',
  LOG: 'log'
};

var ENCABEZADOS = {
  config_clientes: ['cliente_id', 'cliente_nombre', 'activo', 'ga4_property_id', 'gads_customer_id',
    'li_ad_account_id', 'li_org_id', 'hubspot_activo', 'notas',
    'marca_color_principal', 'marca_color_acento', 'marca_color_secundario', 'marca_fuente_titulos', 'marca_logo_url'],
  config_general: ['parametro', 'valor', 'descripcion'],
  raw_ga4: ['fecha', 'cliente_id', 'canal', 'fuente_medio', 'campana', 'sesiones', 'usuarios',
    'usuarios_nuevos', 'sesiones_comprometidas', 'eventos_clave', 'ingresos', 'actualizado',
    'usuarios_activos', 'vistas', 'tiempo_interaccion_seg'],
  raw_ga4_paginas: ['fecha', 'cliente_id', 'pagina', 'vistas', 'usuarios_activos', 'tiempo_interaccion_seg', 'actualizado',
    'sesiones', 'sesiones_comprometidas'],
  raw_google_ads: ['fecha', 'cliente_id', 'cuenta_id', 'campana_id', 'campana', 'tipo_campana', 'moneda',
    'impresiones', 'clics', 'inversion', 'conversiones', 'valor_conversiones', 'actualizado'],
  raw_linkedin_ads: ['fecha', 'cliente_id', 'cuenta_id', 'campana_id', 'campana', 'moneda', 'impresiones',
    'clics', 'clics_landing', 'inversion', 'conversiones', 'leads', 'interacciones', 'actualizado'],
  raw_linkedin_org: ['fecha', 'cliente_id', 'org_id', 'impresiones', 'impresiones_unicas', 'clics',
    'reacciones', 'comentarios', 'compartidos', 'tasa_interaccion', 'seguidores_organicos_nuevos',
    'seguidores_pagados_nuevos', 'actualizado', 'vistas_pagina', 'visitantes_unicos', 'seguidores_totales'],
  raw_hubspot: ['fecha', 'cliente_id', 'metrica', 'fuente', 'cantidad', 'valor', 'actualizado', 'tipo_negocio', 'etapa_negocio'],
  datos_unificados: ['fecha', 'cliente_id', 'cliente', 'plataforma', 'categoria', 'canal', 'campana', 'moneda',
    'impresiones', 'clics', 'inversion', 'conversiones', 'valor_conversiones', 'sesiones', 'usuarios',
    'leads', 'negocios_creados', 'negocios_ganados', 'valor_negocios', 'seguidores_nuevos', 'interacciones',
    'fuente_medio', 'pagina', 'usuarios_activos', 'vistas', 'sesiones_comprometidas', 'tiempo_interaccion_seg',
    'mqls', 'negocios_cierre', 'valor_negocios_cierre', 'negocios_perdidos', 'tipo_negocio', 'etapa_negocio',
    'vistas_pagina_li', 'visitantes_unicos_li', 'seguidores_totales'],
  log: ['momento', 'fuente', 'cliente_id', 'estado', 'filas', 'mensaje'],
  linkedin_competidores: ['mes', 'cliente_id', 'competidor', 'es_cliente', 'seguidores_totales', 'nuevos_seguidores', 'nuevos_var_pct', 'publicaciones', 'publicaciones_var_pct', 'comentarios', 'comentarios_var_pct', 'reacciones', 'reacciones_var_pct', 'periodo_linkedin', 'capturado'],
  usuarios: ['email', 'nombre', 'rol', 'clientes', 'activo', 'acceso'],
  narrativas: ['clave', 'seccion', 'clientes', 'desde', 'hasta', 'texto', 'autor', 'actualizado']
};

var PARAMETROS_DEFECTO = [
  ['dias_ventana', 7, 'Días hacia atrás que se re-descargan en cada actualización diaria (corrige conversiones tardías).'],
  ['dias_historico', 90, 'Días hacia atrás para la carga histórica (una sola vez). LinkedIn guarda datos diarios solo ~6 meses.'],
  ['linkedin_version', '202611', 'Versión de la API de LinkedIn (formato AAAAMM). Actualizar cuando LinkedIn retire la versión.'],
  ['hubspot_version', '2026-03', 'Versión de la API de HubSpot (formato AAAA-MM).'],
  ['hubspot_propiedad_fuente', 'hs_analytics_source', 'Propiedad de HubSpot que define la fuente del contacto/negocio.'],
  ['hubspot_propiedad_mql', 'hs_v2_date_entered_marketingqualifiedlead', 'Propiedad de fecha con la que un contacto cuenta como MQL (fecha en que entró a la etapa MQL).'],
  ['hubspot_dias_historico', 400, 'Días hacia atrás para la carga histórica de HubSpot (más de un año, para comparar meses).'],
  ['web_client_id', '', 'ID de cliente OAuth (Google Cloud) del portal web 27zero Reportes. Termina en .apps.googleusercontent.com'],
  ['narrativa_clientes_editan', 'NO', 'SI = los usuarios con rol cliente también pueden escribir el análisis en el portal. NO = solo lo leen.']
];

/* ---------------- Menú ---------------- */

function onOpen() {
  var ui = SpreadsheetApp.getUi();
  ui.createMenu('27zero Datos')
    .addItem('Abrir consultas', 'abrirConsultas')
    .addSeparator()
    .addItem('Preparar hojas (primera vez)', 'prepararHojas')
    .addSeparator()
    .addItem('Actualizar GA4', 'actualizarGA4')
    .addItem('Actualizar LinkedIn Ads', 'actualizarLinkedInAds')
    .addItem('Actualizar LinkedIn página', 'actualizarLinkedInOrganico')
    .addItem('Actualizar HubSpot', 'actualizarHubSpot')
    .addItem('Reconstruir datos_unificados', 'construirUnificado')
    .addSeparator()
    .addSubMenu(ui.createMenu('Carga histórica')
      .addItem('Historia de 2 años (todo)', 'cargarHistoria2Anios')
      .addItem('Reanudar si se detuvo', 'reanudarHistoria')
      .addItem('Ver avance', 'verAvanceHistoria')
      .addItem('Cancelar', 'cancelarHistoria')
      .addSeparator()
      .addItem('GA4', 'historicoGA4')
      .addItem('LinkedIn Ads', 'historicoLinkedInAds')
      .addItem('LinkedIn página', 'historicoLinkedInOrganico')
      .addItem('HubSpot', 'historicoHubSpot'))
    .addSubMenu(ui.createMenu('Credenciales')
      .addItem('LinkedIn Ads', 'credencialesLinkedInAds')
      .addItem('LinkedIn página', 'credencialesLinkedInOrganico')
      .addItem('HubSpot (por cliente)', 'credencialHubSpot')
      .addItem('Ver estado', 'verEstadoCredenciales'))
    .addSubMenu(ui.createMenu('Programación')
      .addItem('Activar actualización diaria', 'instalarProgramacion')
      .addItem('Desactivar actualización diaria', 'quitarProgramacion'))
    .addToUi();
}

/* ---------------- Preparación de hojas ---------------- */

function prepararHojas() {
  Object.keys(ENCABEZADOS).forEach(function (nombre) { hoja_(nombre); });
  var sh = hoja_(HOJAS.GENERAL);
  var existentes = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues().map(function (r) { return r[0]; }) : [];
  PARAMETROS_DEFECTO.forEach(function (p) {
    if (existentes.indexOf(p[0]) === -1) sh.appendRow(p);
  });
  SpreadsheetApp.getActive().toast('Hojas listas. Completa config_clientes y las credenciales.', '27zero Datos', 8);
}

/* ---------------- Parámetros y clientes ---------------- */

var CACHE_PARAMS_ = null;

function getParam_(nombre) {
  if (!CACHE_PARAMS_) {
    CACHE_PARAMS_ = {};
    PARAMETROS_DEFECTO.forEach(function (p) { CACHE_PARAMS_[p[0]] = p[1]; });
    var sh = SpreadsheetApp.getActive().getSheetByName(HOJAS.GENERAL);
    if (sh && sh.getLastRow() > 1) {
      sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues().forEach(function (r) {
        if (r[0] !== '' && r[1] !== '') CACHE_PARAMS_[String(r[0]).trim()] = r[1];
      });
    }
  }
  return CACHE_PARAMS_[nombre];
}

function esSi_(v) {
  if (v === true) return true;
  return ['SI', 'SÍ', 'YES', 'TRUE', '1', 'X'].indexOf(String(v).trim().toUpperCase()) !== -1;
}

function getClientes_() {
  var sh = SpreadsheetApp.getActive().getSheetByName(HOJAS.CLIENTES);
  if (!sh || sh.getLastRow() < 2) return [];
  var datos = sh.getRange(1, 1, sh.getLastRow(), sh.getLastColumn()).getValues();
  var enc = datos.shift().map(function (h) { return String(h).trim(); });
  return datos.map(function (fila) {
    var o = {};
    enc.forEach(function (h, i) { o[h] = (fila[i] === null || fila[i] === undefined) ? '' : String(fila[i]).trim(); });
    return o;
  }).filter(function (c) { return c.cliente_id && esSi_(c.activo); });
}

/* ---------------- Credenciales ---------------- */

function credencialesLinkedInAds() { pedirCredencialesLinkedIn_('LI_ADS', 'LinkedIn Ads'); }
function credencialesLinkedInOrganico() { pedirCredencialesLinkedIn_('LI_ORG', 'LinkedIn página'); }

function pedirCredencialesLinkedIn_(prefijo, nombre) {
  var ui = SpreadsheetApp.getUi();
  var props = PropertiesService.getScriptProperties();
  var campos = [
    ['ACCESS_TOKEN', 'Access token (obligatorio).'],
    ['REFRESH_TOKEN', 'Refresh token (opcional; solo si tu app de LinkedIn los tiene habilitados).'],
    ['CLIENT_ID', 'Client ID de la app (opcional; necesario para renovar el token solo).'],
    ['CLIENT_SECRET', 'Client Secret de la app (opcional; necesario para renovar el token solo).']
  ];
  for (var i = 0; i < campos.length; i++) {
    var r = ui.prompt(nombre + ' · ' + campos[i][0], campos[i][1] + '\n\nDeja vacío para conservar el valor actual.', ui.ButtonSet.OK_CANCEL);
    if (r.getSelectedButton() !== ui.Button.OK) return;
    var v = r.getResponseText().trim();
    if (v) {
      props.setProperty(prefijo + '_' + campos[i][0], v);
      if (campos[i][0] === 'ACCESS_TOKEN') props.setProperty(prefijo + '_TOKEN_FECHA', String(Date.now()));
    }
  }
  ui.alert('Credenciales de ' + nombre + ' guardadas.');
}

function credencialHubSpot() {
  var ui = SpreadsheetApp.getUi();
  var r1 = ui.prompt('HubSpot', 'Escribe el cliente_id (tal como está en config_clientes):', ui.ButtonSet.OK_CANCEL);
  if (r1.getSelectedButton() !== ui.Button.OK) return;
  var cid = r1.getResponseText().trim();
  if (!cid) return;
  var r2 = ui.prompt('HubSpot · ' + cid, 'Pega la Service Key del portal de HubSpot de este cliente\n(permisos de lectura: contactos y negocios).', ui.ButtonSet.OK_CANCEL);
  if (r2.getSelectedButton() !== ui.Button.OK) return;
  var key = r2.getResponseText().trim();
  if (!key) return;
  PropertiesService.getScriptProperties().setProperty('HUBSPOT_KEY_' + cid, key);
  ui.alert('Service Key de HubSpot guardada para ' + cid + '.');
}

function verEstadoCredenciales() {
  var p = PropertiesService.getScriptProperties().getProperties();
  var lineas = [];
  [['LI_ADS', 'LinkedIn Ads'], ['LI_ORG', 'LinkedIn página']].forEach(function (x) {
    if (!p[x[0] + '_ACCESS_TOKEN']) { lineas.push(x[1] + ': SIN TOKEN'); return; }
    var edad = p[x[0] + '_TOKEN_FECHA'] ? Math.floor((Date.now() - Number(p[x[0] + '_TOKEN_FECHA'])) / 86400000) : '?';
    var auto = (p[x[0] + '_REFRESH_TOKEN'] && p[x[0] + '_CLIENT_ID'] && p[x[0] + '_CLIENT_SECRET']) ? 'se renueva solo' : 'renovación manual (vence a los 60 días)';
    lineas.push(x[1] + ': token cargado hace ' + edad + ' días · ' + auto);
  });
  var hs = Object.keys(p).filter(function (k) { return k.indexOf('HUBSPOT_KEY_') === 0; })
    .map(function (k) { return k.replace('HUBSPOT_KEY_', ''); });
  lineas.push('HubSpot: ' + (hs.length ? 'clientes con llave → ' + hs.join(', ') : 'ninguna llave cargada'));
  SpreadsheetApp.getUi().alert('Estado de credenciales\n\n' + lineas.join('\n'));
}

/* ---------------- Programación diaria ---------------- */

var TAREAS_DIARIAS_ = [
  ['actualizarGA4', 5],
  ['actualizarLinkedInAds', 6],
  ['actualizarLinkedInOrganico', 7],
  ['actualizarHubSpot', 8],
  ['construirUnificado', 9]
];

function instalarProgramacion() {
  quitarProgramacion(true);
  TAREAS_DIARIAS_.forEach(function (t) {
    ScriptApp.newTrigger(t[0]).timeBased().everyDays(1).atHour(t[1]).create();
  });
  SpreadsheetApp.getActive().toast('Actualización diaria activada (5:00–9:00 a. m., zona horaria de la hoja).', '27zero Datos', 8);
}

function quitarProgramacion(silencioso) {
  var nombres = TAREAS_DIARIAS_.map(function (t) { return t[0]; });
  ScriptApp.getProjectTriggers().forEach(function (tr) {
    if (nombres.indexOf(tr.getHandlerFunction()) !== -1) ScriptApp.deleteTrigger(tr);
  });
  if (silencioso !== true) SpreadsheetApp.getActive().toast('Actualización diaria desactivada.', '27zero Datos', 5);
}
