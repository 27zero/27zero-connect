/* 27zero Connect · Conexiones OAuth del cliente seleccionado (HubSpot, Google, LinkedIn). */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var LANG = function () { try { return localStorage.getItem('z27_lang') || 'en'; } catch (e) { return 'en'; } };
  var L = function (es, en) { return LANG() === 'es' ? es : en; };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var ICONO = { hubspot: 'database', google: 'bar-chart-3', linkedin: 'linkedin', linkedin_ads: 'megaphone' };
  var DESC = {
    hubspot: ['Contactos, MQLs y negocios del CRM.', 'Contacts, MQLs and deals from the CRM.'],
    google: ['Google Analytics 4 y Google Ads con el mismo inicio de sesión.', 'Google Analytics 4 and Google Ads with one sign-in.'],
    linkedin: ['Página de empresa: impresiones, interacciones, seguidores y visitas.', 'Company page: impressions, engagement, followers and visits.'],
    linkedin_ads: ['Campañas de LinkedIn Ads: inversión, clics y leads.', 'LinkedIn Ads campaigns: spend, clicks and leads.']
  };
  var TRAMO = { hubspot: 60, google: 90, linkedin: 180, linkedin_ads: 180 };
  var estado = [];

  function token() { try { return sessionStorage.getItem('z27_token') || ''; } catch (e) { return ''; } }
  function cliente() { var s = $('cliente'); return s ? s.value : ''; }
  function nombreCliente() { var s = $('cliente'); return s && s.selectedOptions[0] ? s.selectedOptions[0].textContent : ''; }

  function api(accion, extra) {
    var body = Object.assign({ token: token(), accion: accion, cliente: cliente() }, extra || {});
    return fetch('/api/rpc', { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json(); })
      .then(function (j) { if (!j.ok) throw new Error(j.error || L('Error del servidor.', 'Server error.')); return j.datos; });
  }

  function aviso(txt, tipo) {
    var a = $('conexAviso');
    a.textContent = txt || '';
    a.className = 'conex-aviso' + (txt ? '' : ' hidden') + (tipo ? ' conex-' + tipo : '');
  }

  function fecha(iso) { return iso ? new Date(iso).toLocaleString(LANG() === 'es' ? 'es-CO' : 'en-US', { dateStyle: 'medium', timeStyle: 'short' }) : '—'; }

  function pintar() {
    $('conexCliente').textContent = nombreCliente();
    $('conexLista').innerHTML = estado.map(function (p) {
      var c = p.conexion, chip, cuerpo = '', botones = '';
      if (!p.disponible) {
        chip = '<span class="conex-chip">' + esc(L('Próximamente', 'Coming soon')) + '</span>';
      } else if (!c) {
        chip = '<span class="conex-chip">' + esc(L('Sin conectar', 'Not connected')) + '</span>';
        botones = '<button class="btn-primary" data-acc="conectar" data-p="' + p.plataforma + '">' + esc(L('Conectar', 'Connect')) + '</button>';
      } else {
        var ok = c.estado === 'activa';
        chip = '<span class="conex-chip ' + (ok ? 'conex-ok' : c.estado === 'error' ? 'conex-err' : 'conex-pend') + '">' +
          esc(ok ? L('Conectado', 'Connected') : c.estado === 'error' ? L('Con error', 'Error') : L('Elige las cuentas', 'Choose accounts')) + '</span>';
        if (c.disponibles.length > 1 || !c.cuentas.length) {
          var elegidas = c.cuentas.map(function (x) { return x.tipo + ':' + x.id; });
          cuerpo += '<div class="conex-cuentas">' + c.disponibles.map(function (d) {
            var id = d.tipo + ':' + d.id;
            return '<label><input type="checkbox" value="' + esc(id) + '"' + (elegidas.indexOf(id) !== -1 ? ' checked' : '') + '> ' + esc(d.nombre) + ' <span class="hint">' + esc(d.tipo) + ' · ' + esc(d.id) + '</span></label>';
          }).join('') + '</div>';
          if (!c.disponibles.length) cuerpo += '<p class="hint">' + esc(L('Esta cuenta no tiene acceso a ninguna propiedad, cuenta o página.', 'This login has no access to any property, account or page.')) + '</p>';
          botones += '<button class="btn-ghost" data-acc="cuentas" data-p="' + p.plataforma + '">' + esc(L('Guardar cuentas', 'Save accounts')) + '</button>';
        } else {
          cuerpo += '<p class="conex-meta">' + c.cuentas.map(function (x) { return esc(x.nombre); }).join(' · ') + '</p>';
        }
        cuerpo += '<p class="conex-meta">' + esc(L('Conectado por ', 'Connected by ')) + esc(c.conectado_por) + ' · ' + esc(L('Última actualización: ', 'Last refresh: ')) + esc(fecha(c.ultimo_sync)) + '</p>';
        if (c.error) cuerpo += '<p class="conex-error">' + esc(c.error) + '</p>';
        if (c.cuentas.length) botones += '<button class="btn-ghost" data-acc="sync" data-p="' + p.plataforma + '">' + esc(L('Actualizar ahora', 'Refresh now')) + '</button>' +
          '<button class="btn-ghost" data-acc="historia" data-p="' + p.plataforma + '">' + esc(L('Cargar 2 años', 'Load 2 years')) + '</button>';
        botones += '<button class="btn-ghost" data-acc="conectar" data-p="' + p.plataforma + '">' + esc(L('Reconectar', 'Reconnect')) + '</button>' +
          '<button class="btn-ghost conex-quitar" data-acc="quitar" data-p="' + p.plataforma + '">' + esc(L('Desconectar', 'Disconnect')) + '</button>';
      }
      return '<div class="conex-item"><div class="conex-ico"><i data-lucide="' + ICONO[p.plataforma] + '"></i></div><div class="conex-main">' +
        '<div class="conex-titulo"><b>' + esc(p.nombre) + '</b>' + chip + '</div><p class="hint">' + esc(L(DESC[p.plataforma][0], DESC[p.plataforma][1])) + '</p>' +
        cuerpo + '<div class="conex-botones">' + botones + '</div></div></div>';
    }).join('');
    if (window.lucide) lucide.createIcons();
  }

  function cargar() {
    if (!cliente()) return;
    $('conexLista').innerHTML = '<p class="hint">' + esc(L('Cargando…', 'Loading…')) + '</p>';
    return api('conexiones_listar').then(function (d) { estado = d; pintar(); }).catch(function (e) { aviso(e.message, 'err'); });
  }

  function abrir() { $('conexModal').classList.remove('hidden'); aviso(''); cargar(); }
  function cerrar() { $('conexModal').classList.add('hidden'); }

  /** Carga de historia: tramos de N días hacia atrás hasta 24 meses + 1 (igual que el piloto). */
  function historia(plataforma, boton) {
    var hoy = new Date(), ini = new Date(Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth() - 25, 1));
    var fin = new Date(Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth(), hoy.getUTCDate() - 1));
    var tramos = [], tam = TRAMO[plataforma] * 86400000;
    for (var t = ini.getTime(); t <= fin.getTime(); t += tam) tramos.push([t, Math.min(t + tam - 86400000, fin.getTime())]);
    var iso = function (ms) { return new Date(ms).toISOString().slice(0, 10); };
    var i = 0, filas = 0;
    boton.disabled = true;
    (function siguiente() {
      if (i >= tramos.length) { boton.disabled = false; aviso(L('Historia cargada: ', 'History loaded: ') + filas + L(' filas.', ' rows.'), 'ok'); return cargar(); }
      aviso(L('Cargando historia… parte ', 'Loading history… part ') + (i + 1) + '/' + tramos.length, 'info');
      api('conexion_sincronizar', { plataforma: plataforma, desde: iso(tramos[i][0]), hasta: iso(tramos[i][1]) })
        .then(function (r) { filas += r.filas; i++; siguiente(); })
        .catch(function (e) { boton.disabled = false; aviso(e.message, 'err'); });
    })();
  }

  document.addEventListener('click', function (ev) {
    var b = ev.target.closest && ev.target.closest('[data-acc]');
    if (!b || !$('conexModal').contains(b)) return;
    var p = b.getAttribute('data-p'), acc = b.getAttribute('data-acc');
    if (acc === 'conectar') {
      b.disabled = true;
      api('conexion_iniciar', { plataforma: p }).then(function (r) { location.href = r.url; }).catch(function (e) { b.disabled = false; aviso(e.message, 'err'); });
    } else if (acc === 'cuentas') {
      var ids = [].map.call(b.closest('.conex-item').querySelectorAll('input[type=checkbox]:checked'), function (x) { return x.value; });
      api('conexion_cuentas', { plataforma: p, cuentas: ids }).then(function (d) { estado = d; pintar(); aviso(L('Cuentas guardadas.', 'Accounts saved.'), 'ok'); }).catch(function (e) { aviso(e.message, 'err'); });
    } else if (acc === 'sync') {
      b.disabled = true; aviso(L('Actualizando…', 'Refreshing…'), 'info');
      api('conexion_sincronizar', { plataforma: p }).then(function (r) { aviso(L('Listo: ', 'Done: ') + r.filas + L(' filas.', ' rows.'), 'ok'); cargar(); })
        .catch(function (e) { b.disabled = false; aviso(e.message, 'err'); });
    } else if (acc === 'historia') {
      historia(p, b);
    } else if (acc === 'quitar') {
      if (!b.dataset.confirmar) { b.dataset.confirmar = '1'; b.textContent = L('¿Seguro? Clic otra vez', 'Sure? Click again'); return; }
      api('conexion_quitar', { plataforma: p }).then(function (d) { estado = d; pintar(); aviso(L('Desconectado.', 'Disconnected.'), 'ok'); }).catch(function (e) { aviso(e.message, 'err'); });
    }
  });

  function iniciar() {
    $('btnConexiones').addEventListener('click', abrir);
    $('conexCerrar').addEventListener('click', cerrar);
    $('conexModal').addEventListener('click', function (e) { if (e.target === $('conexModal')) cerrar(); });
    // Regreso del OAuth: ?conexion=ok&cliente=…&plataforma=…
    var q = new URLSearchParams(location.search);
    if (q.get('conexion')) {
      var res = q.get('conexion'), cli = q.get('cliente'), det = q.get('detalle');
      history.replaceState(null, '', location.pathname);
      (function esperar(n) {
        var s = $('cliente');
        if ((!s || !s.options.length) && n < 60) return setTimeout(function () { esperar(n + 1); }, 250);
        if (cli && s) { s.value = cli; s.dispatchEvent(new Event('change')); }
        abrir();
        aviso(res === 'ok' ? L('Conexión lista. Si aparece la lista, elige qué cuentas usar y luego carga la historia.', 'Connected. If a list appears, choose the accounts, then load the history.')
          : res === 'cancelada' ? L('Conexión cancelada.', 'Connection cancelled.') + (det ? ' ' + det : '') : (det || L('No se pudo conectar.', 'Could not connect.')),
          res === 'ok' ? 'ok' : 'err');
      })(0);
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
