/**
 * Convierte las filas crudas de cada fuente al formato "datos_unificados" que usa el motor.
 * Es la misma lógica de 06_Unificar.gs del piloto, pero se aplica al leer (no hay que reconstruir nada).
 */
export type Fila = Record<string, any>;

const n = (v: any) => (v === '' || v == null || isNaN(Number(v)) ? 0 : Number(v));

export function unificar(fuente: string, o: Fila, clienteNombre: string): Fila | null {
  const base: Fila = { fecha: String(o.fecha).slice(0, 10), cliente_id: o.cliente_id, cliente: clienteNombre };
  switch (fuente) {
    case 'ga4':
      return { ...base, plataforma: 'Google Analytics', categoria: 'web', canal: o.canal, campana: o.campana, fuente_medio: o.fuente_medio,
        conversiones: o.eventos_clave, valor_conversiones: o.ingresos, sesiones: o.sesiones, usuarios: o.usuarios,
        usuarios_activos: o.usuarios_activos, vistas: o.vistas, sesiones_comprometidas: o.sesiones_comprometidas,
        tiempo_interaccion_seg: o.tiempo_interaccion_seg };
    case 'ga4_paginas':
      return { ...base, plataforma: 'Google Analytics · Páginas', categoria: 'web', pagina: o.pagina, vistas: o.vistas,
        usuarios_activos: o.usuarios_activos, tiempo_interaccion_seg: o.tiempo_interaccion_seg, sesiones: o.sesiones,
        sesiones_comprometidas: o.sesiones_comprometidas };
    case 'google_ads':
      return { ...base, plataforma: 'Google Ads', categoria: 'pago', canal: o.tipo_campana, campana: o.campana, moneda: o.moneda,
        impresiones: o.impresiones, clics: o.clics, inversion: o.inversion, conversiones: o.conversiones, valor_conversiones: o.valor_conversiones };
    case 'linkedin_ads':
      return { ...base, plataforma: 'LinkedIn Ads', categoria: 'pago', canal: 'Paid Social', campana: o.campana, moneda: o.moneda,
        impresiones: o.impresiones, clics: o.clics, inversion: o.inversion, conversiones: o.conversiones, leads: o.leads, interacciones: o.interacciones };
    case 'linkedin_org':
      return { ...base, plataforma: 'LinkedIn', categoria: 'organico', canal: 'Organic Social', impresiones: o.impresiones, clics: o.clics,
        seguidores_nuevos: n(o.seguidores_organicos_nuevos) + n(o.seguidores_pagados_nuevos),
        interacciones: n(o.reacciones) + n(o.comentarios) + n(o.compartidos) + n(o.clics),
        vistas_pagina_li: o.vistas_pagina, visitantes_unicos_li: o.visitantes_unicos, seguidores_totales: o.seguidores_totales };
    case 'hubspot': {
      const x: Fila = { ...base, plataforma: 'HubSpot', categoria: 'crm', canal: o.fuente, tipo_negocio: o.tipo_negocio, etapa_negocio: o.etapa_negocio };
      if (o.metrica === 'contactos_creados') x.leads = o.cantidad;
      if (o.metrica === 'mqls') x.mqls = o.cantidad;
      if (o.metrica === 'negocios_creados') x.negocios_creados = o.cantidad;
      if (o.metrica === 'negocios_cierre') { x.negocios_cierre = o.cantidad; x.valor_negocios_cierre = o.valor; }
      if (o.metrica === 'negocios_ganados') { x.negocios_ganados = o.cantidad; x.valor_negocios = o.valor; }
      if (o.metrica === 'negocios_perdidos') x.negocios_perdidos = o.cantidad;
      return x;
    }
    default:
      return null;
  }
}
