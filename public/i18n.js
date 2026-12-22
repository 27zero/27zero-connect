/* 27zero Reportes — textos en inglés para lo que llega del servidor en español
 * (nombres de métricas, dimensiones, periodos, plataformas, valores y avisos).
 * Los textos propios de la interfaz están en app.js como pares L('español', 'English').
 */
(function () {
  'use strict';

  // Nombre genérico en inglés de cada métrica, y nombre oficial por plataforma cuando difiere.
  var METRICAS = {
    impresiones: 'Impressions', clics: 'Clicks', inversion: 'Spend', conversiones: 'Conversions',
    valor_conversiones: 'Conversion value', interacciones: 'Engagements', seguidores_nuevos: 'New followers',
    seguidores_totales: 'Total followers', vistas_pagina_li: 'Page views', visitantes_unicos_li: 'Unique visitors',
    sesiones: 'Sessions', usuarios_activos: 'Active users', usuarios: 'Total users', vistas: 'Views',
    sesiones_comprometidas: 'Engaged sessions', tiempo_interaccion_seg: 'User engagement duration',
    mqls: 'MQLs', leads: 'Leads', negocios_creados: 'Deals created', negocios_ganados: 'Closed won deals',
    valor_negocios: 'Closed won amount', negocios_perdidos: 'Closed lost deals',
    negocios_cierre: 'Deals closing in period', valor_negocios_cierre: 'Amount of deals closing in period',
    ctr: 'CTR', cpc: 'CPC', cpm: 'CPM', tasa_conversion: 'Conversion rate', cpa: 'Cost per conversion',
    cpl: 'Cost per lead', roas: 'ROAS', tasa_interaccion: 'Engagement rate', tasa_rebote: 'Bounce rate',
    tasa_participacion: 'Engagement rate (GA4)', tiempo_prom_sesion: 'Average engagement time per session',
    tiempo_prom_usuario: 'Average engagement time per active user', vistas_por_sesion: 'Views per session',
    tasa_cierre: 'Win rate', costo_por_negocio: 'Cost per closed won deal'
  };
  var METRICAS_POR_PLATAFORMA = {
    'inversion|Google Ads': 'Cost', 'inversion|LinkedIn Ads': 'Total spent',
    'conversiones|Google Analytics': 'Key events', 'leads|HubSpot': 'Contacts created',
    'interacciones|LinkedIn': 'Engagements (reactions + comments + reposts + clicks)',
    'tasa_participacion|Google Analytics': 'Engagement rate', 'sesiones|Google Analytics · Páginas': 'Sessions (that viewed the page)'
  };
  var DIMENSIONES = {
    fecha: 'Date', semana: 'Week (Monday)', mes: 'Month', cliente: 'Client', plataforma: 'Platform',
    categoria: 'Category', canal: 'Channel', campana: 'Campaign', fuente_medio: 'Source / medium',
    pagina: 'Page', tipo_negocio: 'Deal type', etapa_negocio: 'Deal stage', moneda: 'Currency'
  };
  var PERIODOS = {
    ayer: 'Yesterday', ultimos_7: 'Last 7 days', ultimos_30: 'Last 30 days', ultimos_90: 'Last 90 days',
    este_mes: 'This month', mes_pasado: 'Last month', este_anio: 'This year', anio_pasado: 'Last year',
    ultimos_12m: 'Last 12 months', ultimos_24m: 'Last 24 months', personalizado: 'Custom'
  };
  var PLATAFORMAS = { 'Google Analytics · Páginas': 'Google Analytics · Pages' };
  var GRUPOS = { 'Sitio web (GA4)': 'Website (GA4)', 'Pauta y LinkedIn': 'Ads and LinkedIn', 'CRM (HubSpot)': 'CRM (HubSpot)', 'Otras': 'Other' };
  var VALORES = {
    '(sin fuente)': '(no source)', '(sin tipo)': '(no type)', '(sin etapa)': '(no stage)', '(sin página)': '(no page)',
    '(sin campaña)': '(no campaign)', '(sin canal)': '(no channel)', '(sin dato)': '(not set)', 'Total': 'Total',
    pago: 'paid', organico: 'organic', web: 'web', crm: 'crm', email: 'email'
  };
  var AVISOS = [
    [/^La comparación solo se aplica sin dimensiones de tiempo; se mostró sin comparar\.$/, 'Comparison only works without time dimensions, so it is shown without comparison.'],
    [/^Hay inversión en varias monedas \((.*)\): se agregó la dimensión Moneda\.$/, 'Spend comes in several currencies ($1): the Currency dimension was added.'],
    [/^Las conversiones vienen de varias plataformas \((.*)\), cada una con su propia atribución: se separó por Plataforma\.$/, 'Conversions come from several platforms ($1), each with its own attribution: they were split by Platform.'],
    [/^El total de conversiones no suma plataformas distintas; compáralas fila por fila\.$/, 'The conversions total does not add up different platforms; compare them row by row.'],
    [/^Elegiste Google Analytics y Google Analytics · Páginas juntas.*$/, 'You picked Google Analytics and Google Analytics · Pages together: views and time are counted in both. Use only one.'],
    [/^Usuarios: el total es el valor exacto de GA4 para el periodo\..*$/, 'Users: the total is the exact GA4 value for the period. Rows add up days or channels, so they can add up to more than the total.'],
    [/^No hay datos para esos filtros en el periodo (\S+) a (\S+)\.$/, 'There is no data for these filters between $1 and $2.'],
    [/^Solo hay datos desde (\S+): el periodo de comparación \((\S+) a (\S+)\) está incompleto y la variación puede no ser real\.$/, 'Data is only available from $1: the comparison period ($2 to $3) is incomplete, so the change may not be real.'],
    [/^Solo hay datos desde (\S+): el periodo pedido empieza antes, así que los totales cubren menos días\.$/, 'Data is only available from $1: the requested period starts earlier, so totals cover fewer days.'],
    // Mensajes de error del servidor
    [/^Tu usuario solo tiene acceso al resumen mensual\.$/, 'Your user only has access to the monthly scorecard.'],
    [/^No tienes acceso a esos clientes\.$/, 'You do not have access to those clients.'],
    [/^Elige al menos una métrica\.$/, 'Pick at least one metric.'],
    [/^Revisa las fechas personalizadas\.$/, 'Check the custom dates.'],
    [/^Inicia sesión con Google\.$/, 'Sign in with Google.'],
    [/^La sesión no es válida o venció\. Vuelve a iniciar sesión\.$/, 'Your session is not valid or expired. Please sign in again.'],
    [/^La sesión venció\. Vuelve a iniciar sesión\.$/, 'Your session expired. Please sign in again.'],
    [/^Tu cuenta \((.*)\) no tiene acceso\. Pide acceso a 27zero\.$/, 'Your account ($1) does not have access. Ask 27zero for access.'],
    [/^Tu cuenta no tiene clientes asignados\.$/, 'Your account has no clients assigned.'],
    [/^Solo el equipo de 27zero puede administrar usuarios\.$/, 'Only the 27zero team can manage users.'],
    [/^Escribe un correo válido\.$/, 'Enter a valid email.'],
    [/^Elige al menos un cliente para este usuario\.$/, 'Pick at least one client for this user.'],
    [/^No puedes quitarte a ti mismo el rol de admin ni desactivarte\.$/, 'You cannot remove your own admin role or deactivate yourself.'],
    [/^Tu usuario puede leer el análisis, pero no editarlo\.$/, 'Your user can read the analysis but not edit it.']
  ];

  window.I18N_EN = {
    metrica: function (id, plataformas) {
      if (plataformas && plataformas.length === 1 && METRICAS_POR_PLATAFORMA[id + '|' + plataformas[0]]) return METRICAS_POR_PLATAFORMA[id + '|' + plataformas[0]];
      return METRICAS[id];
    },
    dimension: function (id) { return DIMENSIONES[id]; },
    periodo: function (id) { return PERIODOS[id]; },
    plataforma: function (p) { return PLATAFORMAS[p] || p; },
    grupo: function (g) { return GRUPOS[g] || g; },
    valor: function (v) { return Object.prototype.hasOwnProperty.call(VALORES, v) ? VALORES[v] : v; },
    aviso: function (a) {
      for (var i = 0; i < AVISOS.length; i++) if (AVISOS[i][0].test(a)) return a.replace(AVISOS[i][0], AVISOS[i][1]);
      return a;
    },
    dimensionPorNombre: function (nombreEs, dims) { // los encabezados del servidor vienen con el nombre en español
      var d = (dims || []).filter(function (x) { return x.nombre === nombreEs; })[0];
      return d ? DIMENSIONES[d.id] : null;
    }
  };
})();
