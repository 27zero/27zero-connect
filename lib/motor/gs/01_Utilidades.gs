/**
 * 01_Utilidades.gs — fechas, escritura en hojas, log y llamadas HTTP
 */

var DIA_MS_ = 86400000;
var LIMITE_TIEMPO_MS_ = 4.5 * 60 * 1000; // Apps Script corta a los 6 min; dejamos margen

// Zona horaria de la hoja, leída una sola vez por ejecución: fechaClave_ la usa en cada fila
// y pedirla a la hoja miles de veces hacía lentísimas la carga histórica y la diaria.
var TZ_HOJA_ = null;
function tz_() { return TZ_HOJA_ || (TZ_HOJA_ = SpreadsheetApp.getActive().getSpreadsheetTimeZone()); }

/** Devuelve la hoja; si no existe la crea con sus encabezados. */
function hoja_(nombre) {
  var ss = SpreadsheetApp.getActive();
  var sh = ss.getSheetByName(nombre);
  if (!sh) sh = ss.insertSheet(nombre);
  var enc = ENCABEZADOS[nombre];
  if (enc && sh.getLastRow() > 0) {
    // Hojas que ya existían: si se agregaron columnas nuevas, se amplía la hoja y se actualiza el encabezado.
    if (sh.getMaxColumns() < enc.length) {
      var desde = sh.getMaxColumns();
      sh.insertColumnsAfter(desde, enc.length - desde);
      // Las columnas nuevas heredan el formato de la anterior (p. ej. fecha): se limpia para que los números sigan siendo números.
      sh.getRange(1, desde + 1, sh.getMaxRows(), enc.length - desde).clearFormat();
    }
    var actual = sh.getRange(1, 1, 1, enc.length).getValues()[0];
    if (actual.join('|') !== enc.join('|')) {
      // Columnas que cambian de nombre (nuevas): sin formato heredado, para que los números no se lean como fechas.
      enc.forEach(function (h, i) {
        if (String(actual[i]) !== h && h !== 'fecha' && h !== 'actualizado' && sh.getMaxRows() > 1) {
          sh.getRange(2, i + 1, sh.getMaxRows() - 1, 1).setNumberFormat('#,##0.########');
        }
      });
      sh.getRange(1, 1, 1, enc.length).setValues([enc]).setFontWeight('bold').setBackground('#EDEDED');
    }
  }
  if (enc && sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, enc.length).setValues([enc]).setFontWeight('bold').setBackground('#EDEDED');
    sh.setFrozenRows(1);
    if (enc[0] === 'fecha') sh.getRange('A:A').setNumberFormat('yyyy-mm-dd');
  }
  return sh;
}

/* ---------------- Fechas ---------------- */

function isoUTC_(ms) { return Utilities.formatDate(new Date(ms), 'UTC', 'yyyy-MM-dd'); }

function construirRango_(iniUTC, finUTC) {
  var a = new Date(iniUTC), b = new Date(finUTC);
  return {
    inicio: isoUTC_(iniUTC), fin: isoUTC_(finUTC),
    inicioMs: iniUTC, finMs: finUTC,
    inicioPartes: { y: a.getUTCFullYear(), m: a.getUTCMonth() + 1, d: a.getUTCDate() },
    finPartes: { y: b.getUTCFullYear(), m: b.getUTCMonth() + 1, d: b.getUTCDate() }
  };
}

/** Rango que termina AYER (zona horaria de la hoja) y cubre `dias` días. */
function rangoFechas_(dias) {
  dias = Math.max(1, Number(dias) || 7);
  var hoy = Utilities.formatDate(new Date(), tz_(), 'yyyy-MM-dd').split('-').map(Number);
  var finUTC = Date.UTC(hoy[0], hoy[1] - 1, hoy[2]) - DIA_MS_;
  var iniUTC = finUTC - (dias - 1) * DIA_MS_;
  return construirRango_(iniUTC, finUTC);
}

/** Parte un rango en tramos de `tam` días. */
function partirRango_(r, tam) {
  var tramos = [];
  for (var ini = r.inicioMs; ini <= r.finMs; ini += tam * DIA_MS_) {
    tramos.push(construirRango_(ini, Math.min(ini + (tam - 1) * DIA_MS_, r.finMs)));
  }
  return tramos;
}

/** Medianoche local (zona de la hoja) de una fecha 'yyyy-MM-dd', en ms. */
function msLocal_(fecha) {
  return Utilities.parseDate(fecha + ' 00:00:00', tz_(), 'yyyy-MM-dd HH:mm:ss').getTime();
}

/** Normaliza una celda de fecha (Date o texto) a 'yyyy-MM-dd'. */
function fechaClave_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, tz_(), 'yyyy-MM-dd');
  return String(v).slice(0, 10);
}

function num_(v) {
  if (v === null || v === undefined || v === '') return 0;
  var n = Number(v);
  return isNaN(n) ? 0 : n;
}

function pad2_(n) { return (n < 10 ? '0' : '') + n; }

/* ---------------- Escritura ---------------- */

/**
 * Reemplaza en `nombreHoja` las filas de un cliente dentro de [inicio, fin]
 * por `filas` nuevas. Así re-descargar una ventana nunca duplica datos.
 * Columnas fijas: A = fecha, B = cliente_id.
 */
/**
 * Reemplaza las filas de un cliente en una ventana de fechas.
 * soloFaltantes = true (carga histórica): no reemplaza nada; solo agrega al final las fechas que
 * ese cliente todavía no tiene. Así repetir una parte no duplica ni reescribe la hoja.
 */
function escribirVentana_(nombreHoja, clienteId, inicio, fin, filas, soloFaltantes) {
  var lock = LockService.getScriptLock();
  lock.waitLock(60000);
  try {
    var sh = hoja_(nombreHoja);
    var n = ENCABEZADOS[nombreHoja].length;
    var ultima = sh.getLastRow();
    var cid0 = String(clienteId);
    var limpiar = function (rs) {
      return rs.map(function (r) { return r.map(function (v) { return (typeof v === 'string' && /^[=+\-@]/.test(v)) ? "'" + v : v; }); });
    };
    // Camino rápido (carga histórica): si la ventana no tiene filas de este cliente, se agregan al final
    // sin reescribir toda la hoja. Solo se leen las columnas de fecha y cliente.
    var desde = 0; // índice (0 = fila 2) desde el que se reescribe
    if (ultima > 1) {
      var claves = sh.getRange(2, 1, ultima - 1, 2).getValues();
      var fechas = claves.map(function (r) { return fechaClave_(r[0]); });
      var choca = claves.some(function (r, i) { return String(r[1]) === cid0 && fechas[i] >= inicio && fechas[i] <= fin; });
      if (choca && soloFaltantes) {
        var yaEstan = {};
        claves.forEach(function (r, i) { if (String(r[1]) === cid0 && fechas[i] >= inicio && fechas[i] <= fin) yaEstan[fechas[i]] = true; });
        filas = filas.filter(function (r) { return !yaEstan[fechaClave_(r[0])]; });
        choca = false;
      }
      if (!choca) {
        if (filas.length) sh.getRange(ultima + 1, 1, filas.length, n).setValues(limpiar(filas));
        SpreadsheetApp.flush();
        return filas.length;
      }
      // Hoja ordenada por fecha (lo normal): solo se reescribe desde la primera fila >= inicio,
      // así la carga diaria no reescribe 2 años de historia.
      var ordenada = fechas.every(function (f, i) { return i === 0 || fechas[i - 1] <= f; });
      if (ordenada) { while (desde < fechas.length && fechas[desde] < inicio) desde++; }
    }
    if (desde > 0) {
      var cola = sh.getRange(2 + desde, 1, ultima - 1 - desde, n).getValues();
      var resto = cola.filter(function (r) { var f = fechaClave_(r[0]); return !(String(r[1]) === cid0 && f >= inicio && f <= fin); })
        .concat(limpiar(filas));
      resto.sort(function (a, b) {
        var fa = fechaClave_(a[0]), fb = fechaClave_(b[0]);
        if (fa !== fb) return fa < fb ? -1 : 1;
        return String(a[1]).localeCompare(String(b[1]));
      });
      sh.getRange(2 + desde, 1, ultima - 1 - desde, n).clearContent();
      if (resto.length) sh.getRange(2 + desde, 1, resto.length, n).setValues(resto);
      SpreadsheetApp.flush();
      return filas.length;
    }
    var existentes = ultima > 1 ? sh.getRange(2, 1, ultima - 1, n).getValues() : [];
    var cid = String(clienteId);
    var conservar = existentes.filter(function (r) {
      var f = fechaClave_(r[0]);
      return !(String(r[1]) === cid && f >= inicio && f <= fin);
    });
    // Evita que un texto como "=algo" o "+marca" se interprete como fórmula o número.
    filas = filas.map(function (r) {
      return r.map(function (v) { return (typeof v === 'string' && /^[=+\-@]/.test(v)) ? "'" + v : v; });
    });
    var todas = conservar.concat(filas);
    todas.sort(function (a, b) {
      var fa = fechaClave_(a[0]), fb = fechaClave_(b[0]);
      if (fa !== fb) return fa < fb ? -1 : 1;
      return String(a[1]).localeCompare(String(b[1]));
    });
    if (ultima > 1) sh.getRange(2, 1, ultima - 1, n).clearContent();
    if (todas.length) sh.getRange(2, 1, todas.length, n).setValues(todas);
    SpreadsheetApp.flush();
    return filas.length;
  } finally {
    lock.releaseLock();
  }
}

/* ---------------- Log ---------------- */

function log_(fuente, clienteId, estado, filas, mensaje) {
  var sh = hoja_(HOJAS.LOG);
  sh.appendRow([new Date(), fuente, clienteId || '', estado, filas || 0, String(mensaje || '').slice(0, 500)]);
  if (sh.getLastRow() > 3000) sh.deleteRows(2, 1000);
}

/* ---------------- Ejecución por cliente ---------------- */

/**
 * Recorre los clientes activos que cumplen `filtro` y ejecuta `fn(cliente)`.
 * Un error en un cliente no detiene a los demás; todo queda en la hoja log.
 */
function ejecutarPorCliente_(fuente, filtro, fn) {
  var t0 = Date.now();
  var clientes;
  try {
    clientes = getClientes_().filter(filtro);
  } catch (e) {
    log_(fuente, '', 'ERROR', 0, e.message);
    return;
  }
  if (!clientes.length) { log_(fuente, '', 'SIN CLIENTES', 0, 'Ningún cliente activo tiene configurada esta fuente.'); return; }
  for (var i = 0; i < clientes.length; i++) {
    var c = clientes[i];
    if (Date.now() - t0 > LIMITE_TIEMPO_MS_) {
      log_(fuente, c.cliente_id, 'PENDIENTE', 0, 'Se acabó el tiempo de ejecución; quedaron clientes sin procesar. Vuelve a ejecutar.');
      break;
    }
    try {
      var filas = fn(c);
      log_(fuente, c.cliente_id, 'OK', filas, '');
    } catch (e) {
      log_(fuente, c.cliente_id, 'ERROR', 0, e.message);
    }
  }
}

function tieneValor_(campo) {
  return function (c) { return c[campo] && String(c[campo]).trim() !== ''; };
}

/* ---------------- HTTP ---------------- */

/** GET/POST con reintentos para 429 y errores 5xx. Devuelve JSON. */
function fetchJson_(url, opciones) {
  opciones = opciones || {};
  opciones.muteHttpExceptions = true;
  var intentos = 0;
  while (true) {
    var resp = UrlFetchApp.fetch(url, opciones);
    var code = resp.getResponseCode();
    if (code >= 200 && code < 300) {
      var txt = resp.getContentText();
      return txt ? JSON.parse(txt) : {};
    }
    if ((code === 429 || code >= 500) && intentos < 3) {
      intentos++;
      Utilities.sleep(2000 * intentos);
      continue;
    }
    throw new Error('HTTP ' + code + ' en ' + url.split('?')[0] + ': ' + resp.getContentText().slice(0, 300));
  }
}
