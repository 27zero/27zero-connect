/**
 * 08_API.gs — API para el portal web estático (27zero Reportes)
 *
 * Se publica como "Aplicación web": Implementar › Nueva implementación › Aplicación web
 *   - Ejecutar como: Yo (dueño de la hoja)
 *   - Quién tiene acceso: Cualquier usuario
 * La seguridad NO depende de la URL: cada petición trae un token de Google (login)
 * que se verifica aquí, y el email debe estar en la pestaña "usuarios".
 *
 * Roles (pestaña usuarios):
 *   admin   → ve todos los clientes y administra usuarios
 *   cliente → ve solo los cliente_id de su columna "clientes" (separados por coma)
 * Acceso (columna "acceso", solo para rol cliente):
 *   completo  → resumen mensual, plantillas e informe personalizado
 *   scorecard → solo el resumen mensual
 * El filtro por cliente y el acceso se aplican SIEMPRE en el servidor.
 */

var HOJA_USUARIOS_ = 'usuarios';
var ENC_USUARIOS_ = ['email', 'nombre', 'rol', 'clientes', 'activo', 'acceso'];

function doGet() {
  return json_({ ok: true, servicio: '27zero Reportes API', hora: new Date().toISOString() });
}

function doPost(e) {
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var usuario = autenticar_(body.token);
    switch (body.accion) {
      case 'opciones':  return json_({ ok: true, datos: opcionesWeb_(usuario) });
      case 'consultar': return json_({ ok: true, datos: consultarWeb_(usuario, body.cfg || {}) });
      case 'scorecard': return json_({ ok: true, datos: scorecardWeb_(usuario, body.general || {}, body.secciones || []) });
      case 'narrativa_guardar':
        return json_({ ok: true, datos: guardarNarrativaWeb_(usuario, body.cfg || {}, body.seccion, body.texto) });
      case 'usuarios_listar':  return json_({ ok: true, datos: listarUsuariosWeb_(usuario) });
      case 'usuario_guardar':  return json_({ ok: true, datos: guardarUsuarioWeb_(usuario, body.usuario || {}) });
      default:          return json_({ ok: false, error: 'Acción no válida.' });
    }
  } catch (err) {
    var codigo = err.codigo || 'error';
    if (codigo === 'error') console.error(err.stack || err);
    return json_({ ok: false, codigo: codigo, error: err.message });
  }
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function errorAuth_(msg) { var e = new Error(msg); e.codigo = 'auth'; return e; }

/* ---------- Autenticación ---------- */

function autenticar_(token) {
  if (!token) throw errorAuth_('Inicia sesión con Google.');
  var clientId = String(getParam_('web_client_id') || '').trim();
  if (!clientId) throw new Error('Falta web_client_id en config_general.');

  var cache = CacheService.getScriptCache();
  var claveCache = 'tok_' + Utilities.base64EncodeWebSafe(
    Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, token)).slice(0, 40);
  var email = cache.get(claveCache);

  if (!email) {
    var resp = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(token), { muteHttpExceptions: true });
    if (resp.getResponseCode() !== 200) throw errorAuth_('La sesión no es válida o venció. Vuelve a iniciar sesión.');
    var info = JSON.parse(resp.getContentText());
    var emisorOk = info.iss === 'accounts.google.com' || info.iss === 'https://accounts.google.com';
    if (info.aud !== clientId || !emisorOk) throw errorAuth_('El token no corresponde a esta aplicación.');
    if (String(info.email_verified) !== 'true') throw errorAuth_('El correo de Google no está verificado.');
    if (Number(info.exp) * 1000 < Date.now()) throw errorAuth_('La sesión venció. Vuelve a iniciar sesión.');
    email = String(info.email).toLowerCase();
    var restante = Math.max(60, Math.min(600, Math.floor(Number(info.exp) - Date.now() / 1000)));
    cache.put(claveCache, email, restante);
  }

  var u = leerUsuarios_()[email];
  if (!u || !esSi_(u.activo)) throw errorAuth_('Tu cuenta (' + email + ') no tiene acceso. Pide acceso a 27zero.');
  var rol = String(u.rol).trim().toLowerCase() === 'admin' ? 'admin' : 'cliente';
  var clientes = String(u.clientes || '').split(',').map(function (s) { return s.trim(); }).filter(String);
  if (rol === 'cliente' && !clientes.length) throw errorAuth_('Tu cuenta no tiene clientes asignados.');
  var acceso = rol === 'admin' ? 'completo' : normalizarAcceso_(u.acceso);
  return { email: email, nombre: u.nombre || email, rol: rol, clientes: clientes, acceso: acceso };
}

function normalizarAcceso_(v) { return String(v || '').trim().toLowerCase() === 'scorecard' ? 'scorecard' : 'completo'; }

/** Con acceso "solo scorecard", el servidor rechaza cualquier consulta que no venga del resumen mensual. */
function exigirAcceso_(usuario, cfg) {
  if (usuario.acceso === 'scorecard' && cfg.vista !== 'scorecard') {
    throw new Error('Tu usuario solo tiene acceso al resumen mensual.');
  }
}

function leerUsuarios_() {
  var sh = SpreadsheetApp.getActive().getSheetByName(HOJA_USUARIOS_);
  var o = {};
  if (!sh || sh.getLastRow() < 2) return o;
  var datos = sh.getRange(1, 1, sh.getLastRow(), sh.getLastColumn()).getValues();
  var enc = datos.shift().map(function (h) { return String(h).trim().toLowerCase(); });
  datos.forEach(function (r) {
    var u = {};
    enc.forEach(function (h, i) { u[h] = r[i]; });
    if (u.email) o[String(u.email).trim().toLowerCase()] = u;
  });
  return o;
}

/** Todos los clientes con su marca: [{id, nombre, marca}] */
function todosLosClientes_() {
  var sh = SpreadsheetApp.getActive().getSheetByName(HOJAS.CLIENTES);
  var todos = [];
  if (!sh || sh.getLastRow() < 2) return todos;
  var datos = sh.getRange(1, 1, sh.getLastRow(), sh.getLastColumn()).getValues();
  var enc = datos.shift().map(function (h) { return String(h).trim().toLowerCase(); });
  var col = function (r, h) { var i = enc.indexOf(h); return i === -1 ? '' : String(r[i] === null ? '' : r[i]).trim(); };
  var hex = function (v) { return /^#[0-9a-f]{6}$/i.test(v) ? v : ''; };
  datos.forEach(function (r) {
    var id = col(r, 'cliente_id');
    if (!id) return;
    var logo = col(r, 'marca_logo_url');
    todos.push({
      id: id, nombre: col(r, 'cliente_nombre') || id,
      marca: {
        principal: hex(col(r, 'marca_color_principal')), acento: hex(col(r, 'marca_color_acento')),
        secundario: hex(col(r, 'marca_color_secundario')),
        fuente: col(r, 'marca_fuente_titulos').replace(/[^A-Za-z0-9 \-]/g, '').slice(0, 40),
        logo: /^https:\/\//.test(logo) ? logo : ''
      }
    });
  });
  return todos;
}

/** Clientes que el usuario puede ver: [{id, nombre, marca}] */
function clientesPermitidos_(usuario) {
  var todos = todosLosClientes_();
  if (usuario.rol === 'admin') return todos;
  return todos.filter(function (c) { return usuario.clientes.indexOf(c.id) !== -1; });
}

/* ---------- Acciones ---------- */

function opcionesWeb_(usuario) {
  var op = getOpcionesConsulta();
  var permitidos = clientesPermitidos_(usuario);
  return {
    usuario: { email: usuario.email, nombre: usuario.nombre, rol: usuario.rol, acceso: usuario.acceso },
    clientes: permitidos,
    plataformas: op.plataformas,
    dimensiones: op.dimensiones,
    metricasBase: op.metricasBase,
    metricasCalc: op.metricasCalc,
    periodos: op.periodos,
    rangoDatos: op.rangoDatos,
    tipos: tiposMetricas_(),
    puedeEditarNarrativa: puedeEditarNarrativa_(usuario)
  };
}

function tiposMetricas_() {
  var t = {};
  Object.keys(METRICAS_BASE_).forEach(function (k) { t[k] = METRICAS_BASE_[k].tipo; });
  Object.keys(METRICAS_CALC_).forEach(function (k) { t[k] = METRICAS_CALC_[k].tipo; });
  return t;
}

/** Normaliza y recorta la configuración que llega del navegador a lo que el usuario puede ver. */
function limpiarCfgWeb_(usuario, cfg) {
  var permitidos = clientesPermitidos_(usuario).map(function (c) { return c.id; });
  var pedidos = (cfg.clientes || []).map(String);
  // Nunca se confía en el navegador: se recorta a lo permitido.
  var clientes = pedidos.length ? pedidos.filter(function (id) { return permitidos.indexOf(id) !== -1; }) : permitidos;
  if (!clientes.length) throw new Error('No tienes acceso a esos clientes.');

  var limpio = {
    nombre: 'web',
    clientes: clientes,
    plataformas: (cfg.plataformas || []).map(String),
    periodo: PERIODOS_[cfg.periodo] ? cfg.periodo : 'ultimos_30',
    desde: String(cfg.desde || ''), hasta: String(cfg.hasta || ''),
    comparar: ['anterior', 'anio', 'anio2'].indexOf(cfg.comparar) !== -1 ? cfg.comparar : 'ninguno',
    dimensiones: (cfg.dimensiones || []).filter(function (d) { return DIMENSIONES_[d]; }).slice(0, 4),
    metricas: (cfg.metricas || []).filter(function (m) { return METRICAS_BASE_[m] || METRICAS_CALC_[m]; }).slice(0, 15),
    filtroCampana: String(cfg.filtroCampana || '').slice(0, 100)
  };
  if (limpio.periodo === 'personalizado' && (!/^\d{4}-\d{2}-\d{2}$/.test(limpio.desde) || !/^\d{4}-\d{2}-\d{2}$/.test(limpio.hasta) || limpio.desde > limpio.hasta)) {
    throw new Error('Revisa las fechas personalizadas.');
  }
  return limpio;
}

function consultarWeb_(usuario, cfg, sinNarrativas) {
  exigirAcceso_(usuario, cfg);
  var limpio = limpiarCfgWeb_(usuario, cfg);
  if (!limpio.metricas.length) throw new Error('Elige al menos una métrica.');

  var res = calcularConsulta_(limpio);
  var clave = claveNarrativa_(limpio, res.periodo);
  if (sinNarrativas) clave = null;
  return {
    encabezado: res.encabezado,
    tipos: res.tipos,
    filas: res.filas,
    total: res.total,
    periodo: { inicio: res.periodo.inicio, fin: res.periodo.fin },
    comparacion: res.comp,
    avisos: res.avisos,
    nDimensiones: res.encabezado.length - res.tipos.filter(function (t) { return t !== 't'; }).length,
    narrativas: clave ? leerNarrativas_(clave) : {},
    puedeEditarNarrativa: puedeEditarNarrativa_(usuario)
  };
}

/* ---------- Narrativas (análisis escrito por el equipo) ---------- */

var HOJA_NARRATIVAS_ = 'narrativas';
var SECCIONES_NARRATIVA_ = ['resumen', 'grafico', 'tabla'];

/**
 * Una narrativa pertenece a: clientes + fuentes + fechas exactas.
 * Así, "Doctums, Google Ads, octubre" tiene su propio análisis, que se ve
 * sin importar qué métricas o dimensiones se elijan.
 */
function claveNarrativa_(limpio, periodo) {
  return [
    limpio.clientes.slice().sort().join(','),
    limpio.plataformas.length ? limpio.plataformas.slice().sort().join(',') : '*',
    periodo.inicio, periodo.fin
  ].join('|');
}

function puedeEditarNarrativa_(usuario) {
  if (usuario.rol === 'admin') return true;
  return esSi_(getParam_('narrativa_clientes_editan'));
}

function hojaNarrativas_() {
  return hoja_(HOJA_NARRATIVAS_); // la crea con encabezados si no existe
}

function leerNarrativas_(clave) {
  var sh = SpreadsheetApp.getActive().getSheetByName(HOJA_NARRATIVAS_);
  var o = {};
  if (!sh || sh.getLastRow() < 2) return o;
  sh.getRange(2, 1, sh.getLastRow() - 1, 8).getValues().forEach(function (r) {
    if (String(r[0]) === clave && r[5] !== '') {
      o[String(r[1])] = { texto: String(r[5]), autor: String(r[6]), actualizado: r[7] instanceof Date ? Utilities.formatDate(r[7], tz_(), 'yyyy-MM-dd HH:mm') : String(r[7]) };
    }
  });
  return o;
}

/** Inserta, actualiza o (con texto vacío) borra la narrativa de una sección. */
function upsertNarrativa_(clave, seccion, clientes, desde, hasta, texto, autor) {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var sh = hojaNarrativas_();
    var n = sh.getLastRow();
    var filas = n > 1 ? sh.getRange(2, 1, n - 1, 2).getValues() : [];
    var idx = -1;
    for (var i = 0; i < filas.length; i++) {
      if (String(filas[i][0]) === clave && String(filas[i][1]) === seccion) { idx = i + 2; break; }
    }
    var ahora = Utilities.formatDate(new Date(), tz_(), 'yyyy-MM-dd HH:mm');
    if (!texto) {
      if (idx > 0) sh.deleteRow(idx);
      return null;
    }
    // El apóstrofo inicial obliga a Sheets a guardarlo como texto (nunca como fórmula).
    var fila = [clave, seccion, clientes, desde, hasta, "'" + texto, autor, "'" + ahora];
    if (idx > 0) sh.getRange(idx, 1, 1, 8).setValues([fila]);
    else sh.appendRow(fila);
    return { texto: texto, autor: autor, actualizado: ahora };
  } finally {
    lock.releaseLock();
  }
}

function guardarNarrativaWeb_(usuario, cfg, seccion, texto) {
  if (!puedeEditarNarrativa_(usuario)) throw new Error('Tu usuario puede leer el análisis, pero no editarlo.');
  if (SECCIONES_NARRATIVA_.indexOf(seccion) === -1) throw new Error('Sección no válida.');
  exigirAcceso_(usuario, cfg);
  texto = String(texto || '').replace(/\r\n/g, '\n').trim().slice(0, 5000);
  var limpio = limpiarCfgWeb_(usuario, cfg);
  var periodo = resolverPeriodo_(limpio);
  var clave = claveNarrativa_(limpio, periodo);
  var guardada = upsertNarrativa_(clave, seccion, limpio.clientes.join(','), periodo.inicio, periodo.fin, texto, usuario.nombre || usuario.email);
  return { seccion: seccion, narrativa: guardada };
}

/* ---------- Usuarios (panel de administración del portal) ---------- */

function exigirAdmin_(usuario) {
  if (usuario.rol !== 'admin') throw new Error('Solo el equipo de 27zero puede administrar usuarios.');
}

function listarUsuariosWeb_(usuario) {
  exigirAdmin_(usuario);
  var us = leerUsuarios_();
  var lista = Object.keys(us).sort().map(function (email) {
    var u = us[email];
    var rol = String(u.rol).trim().toLowerCase() === 'admin' ? 'admin' : 'cliente';
    return {
      email: email, nombre: String(u.nombre || ''), rol: rol,
      clientes: String(u.clientes || '').split(',').map(function (x) { return x.trim(); }).filter(String),
      acceso: rol === 'admin' ? 'completo' : normalizarAcceso_(u.acceso),
      activo: esSi_(u.activo)
    };
  });
  return { usuarios: lista, clientes: todosLosClientes_().map(function (c) { return { id: c.id, nombre: c.nombre }; }) };
}

/** Crea o actualiza un usuario (por email). Valida todo en el servidor. */
function guardarUsuarioWeb_(usuario, datos) {
  exigirAdmin_(usuario);
  var email = String(datos.email || '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('Escribe un correo válido.');
  var rol = datos.rol === 'admin' ? 'admin' : 'cliente';
  var ids = todosLosClientes_().map(function (c) { return c.id; });
  var clientes = (datos.clientes || []).map(String).filter(function (id) { return ids.indexOf(id) !== -1; });
  if (rol === 'cliente' && !clientes.length) throw new Error('Elige al menos un cliente para este usuario.');
  var activo = datos.activo !== false;
  if (email === usuario.email && (rol !== 'admin' || !activo)) throw new Error('No puedes quitarte a ti mismo el rol de admin ni desactivarte.');
  var fila = [email, String(datos.nombre || '').trim().slice(0, 80), rol, rol === 'admin' ? '' : clientes.join(','),
    activo ? 'SI' : 'NO', rol === 'admin' ? 'completo' : normalizarAcceso_(datos.acceso)];

  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var sh = hoja_(HOJA_USUARIOS_);
    var n = sh.getLastRow();
    var emails = n > 1 ? sh.getRange(2, 1, n - 1, 1).getValues().map(function (r) { return String(r[0]).trim().toLowerCase(); }) : [];
    var idx = emails.indexOf(email);
    if (idx !== -1) sh.getRange(idx + 2, 1, 1, fila.length).setValues([fila]);
    else sh.appendRow(fila);
  } finally {
    lock.releaseLock();
  }
  return listarUsuariosWeb_(usuario);
}

/* ---------- Resumen mensual en una sola llamada ---------- */

/**
 * Calcula todas las secciones del resumen mensual en una sola ejecución (los datos se leen una vez)
 * y guarda el resultado en caché hasta que cambian los datos o el día. Las narrativas nunca se guardan
 * en caché: siempre se leen al momento.
 */
function scorecardWeb_(usuario, general, secciones) {
  general.vista = 'scorecard';
  var resGeneral = consultarWeb_(usuario, general);
  var clientes = limpiarCfgWeb_(usuario, general).clientes; // ya recortado a lo que el usuario puede ver
  var hoy = Utilities.formatDate(new Date(), tz_(), 'yyyy-MM-dd');
  var lista = (secciones || []).slice(0, 25).map(function (s) {
    var cfg = s.cfg || {};
    cfg.vista = 'scorecard';
    cfg.clientes = clientes; // cada sección usa exactamente los clientes del resumen
    return { id: String(s.id), cfg: cfg };
  });
  var huella = Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,
    JSON.stringify([clientes, hoy, lista, general.periodo, general.desde, general.hasta, general.comparar]))).slice(0, 32);
  var clave = 'sc_' + versionDatos_() + '_' + huella;

  var guardado = leerCacheGrande_(clave);
  if (guardado) return { general: resGeneral, secciones: guardado, competidores: leerCompetidores_(clientes, resGeneral.periodo, resGeneral.comparacion), cache: true };

  var out = {};
  lista.forEach(function (s) {
    try { out[s.id] = { datos: consultarWeb_(usuario, s.cfg, true) }; }
    catch (e) { out[s.id] = { error: e.message }; }
  });
  guardarCacheGrande_(clave, out, 21600);
  return { general: resGeneral, secciones: out, competidores: leerCompetidores_(clientes, resGeneral.periodo, resGeneral.comparacion), cache: false };
}

/**
 * Competencia de LinkedIn: LinkedIn no la entrega por API. Una tarea programada lee cada mes
 * (día 1) la pantalla LinkedIn › Análisis › Competencia de cada cliente y escribe una fila por
 * página en linkedin_competidores (mes = mes que cierra). Por competidor: seguidores al último mes
 * del periodo; nuevos seguidores, publicaciones, comentarios y reacciones sumados en el periodo.
 * Δ%: se calcula contra el periodo de comparación si está en la hoja; si no, y el periodo es un
 * solo mes comparado con el mes anterior, se usa el Δ% que muestra LinkedIn (vs. 30 días previos).
 */
function leerCompetidores_(clientes, periodo, comparacion) {
  var sh = hoja_('linkedin_competidores');
  if (sh.getLastRow() < 2) return { filas: [], meses: [] };
  var enc = ENCABEZADOS.linkedin_competidores;
  var datos = sh.getRange(2, 1, sh.getLastRow() - 1, enc.length).getValues();
  var col = {}; enc.forEach(function (h, i) { col[h] = i; });
  var METR = ['nuevos', 'publicaciones', 'comentarios', 'reacciones'];
  var COLS = { nuevos: 'nuevos_seguidores', publicaciones: 'publicaciones', comentarios: 'comentarios', reacciones: 'reacciones' };
  var COLP = { nuevos: 'nuevos_var_pct', publicaciones: 'publicaciones_var_pct', comentarios: 'comentarios_var_pct', reacciones: 'reacciones_var_pct' };
  var mesDe = function (v) { return v instanceof Date ? Utilities.formatDate(v, tz_(), 'yyyy-MM') : String(v).trim().slice(0, 7); };
  function resumir(ini, fin) {
    var m0 = ini.slice(0, 7), m1 = fin.slice(0, 7), porComp = {}, meses = {}, periodos = {};
    datos.forEach(function (r) {
      var mes = mesDe(r[col.mes]), cli = String(r[col.cliente_id]).trim(), comp = String(r[col.competidor]).trim();
      if (!comp || mes < m0 || mes > m1 || clientes.indexOf(cli) === -1) return;
      meses[mes] = true;
      if (r[col.periodo_linkedin]) periodos[String(r[col.periodo_linkedin]).trim()] = true;
      var clave = cli + '|' + comp;
      var c = porComp[clave] || (porComp[clave] = { competidor: comp, cliente: cli, propio: false, seguidores: '', mesSeg: '',
        nuevos: 0, publicaciones: 0, comentarios: 0, reacciones: 0, pctLinkedIn: {}, nMeses: 0 });
      var esCli = r[col.es_cliente];
      if (esCli === true || /^(true|si|sí|1|x)$/i.test(String(esCli).trim())) c.propio = true;
      if (r[col.seguidores_totales] !== '' && mes >= c.mesSeg) { c.seguidores = num_(r[col.seguidores_totales]); c.mesSeg = mes; }
      METR.forEach(function (m) {
        c[m] += num_(r[col[COLS[m]]]);
        var p = r[col[COLP[m]]];
        c.pctLinkedIn[m] = (p === '' || p === null) ? null : num_(p);
      });
      c.nMeses++;
    });
    return { porComp: porComp, meses: Object.keys(meses).sort(), periodos: Object.keys(periodos) };
  }
  var act = resumir(periodo.inicio, periodo.fin);
  var prev = comparacion ? resumir(comparacion.inicio, comparacion.fin) : { porComp: {} };
  // ¿El Δ% de LinkedIn sirve? Solo si el periodo es un mes y se compara con el mes inmediatamente anterior.
  var mesAnt = function (m) { var y = +m.slice(0, 4), mm = +m.slice(5, 7) - 1; if (mm === 0) { y--; mm = 12; } return y + '-' + ('0' + mm).slice(-2); };
  var usarLinkedIn = !!comparacion && periodo.inicio.slice(0, 7) === periodo.fin.slice(0, 7) &&
    comparacion.inicio.slice(0, 7) === comparacion.fin.slice(0, 7) && comparacion.inicio.slice(0, 7) === mesAnt(periodo.inicio.slice(0, 7));
  var filas = Object.keys(act.porComp).map(function (k) {
    var a = act.porComp[k], p = prev.porComp[k], f = { competidor: a.competidor, cliente: a.cliente, propio: a.propio, seguidores: a.seguidores,
      seguidoresPrev: p ? p.seguidores : '' };
    METR.forEach(function (m) {
      f[m] = a[m];
      var d = null;
      if (p) d = p[m] ? Math.round((a[m] - p[m]) / p[m] * 1000) / 10 : (a[m] ? null : 0);
      else if (usarLinkedIn && a.nMeses === 1) d = a.pctLinkedIn[m];
      f[m + 'Pct'] = d;
    });
    return f;
  }).sort(function (x, y) { return (y.seguidores || 0) - (x.seguidores || 0); });
  return { filas: filas, meses: act.meses, periodos: act.periodos };
}

/** CacheService guarda hasta 100 KB por clave: los resultados grandes se parten en trozos. */
function guardarCacheGrande_(clave, valor, segundos) {
  try {
    var txt = JSON.stringify(valor), tam = 90000, partes = {};
    var n = Math.ceil(txt.length / tam);
    if (n > 20) return; // demasiado grande: no se guarda
    for (var i = 0; i < n; i++) partes[clave + '_' + i] = txt.slice(i * tam, (i + 1) * tam);
    partes[clave] = String(n);
    CacheService.getScriptCache().putAll(partes, segundos);
  } catch (e) { /* sin caché: no pasa nada */ }
}
function leerCacheGrande_(clave) {
  try {
    var cache = CacheService.getScriptCache(), n = Number(cache.get(clave));
    if (!n) return null;
    var claves = [];
    for (var i = 0; i < n; i++) claves.push(clave + '_' + i);
    var partes = cache.getAll(claves), txt = '';
    for (var j = 0; j < n; j++) { if (!partes[claves[j]]) return null; txt += partes[claves[j]]; }
    return JSON.parse(txt);
  } catch (e) { return null; }
}
