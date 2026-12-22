# 27zero Connect

Plataforma de reportes de marketing donde **cada cliente conecta sus cuentas con un clic** (OAuth), sin tokens ni llaves a mano.
Es la evolución de 27zero Reportes (Google Sheets + Apps Script), que sigue funcionando aparte y no se toca.

## Qué se reutiliza del piloto

| Pieza | En el piloto | Aquí |
|---|---|---|
| Portal (scorecard, plantillas, informe personalizado, marca, PDF, EN/ES) | `27zero-reportes` | `public/` (copia; `app.js` sin cambios) |
| Motor de consultas y reglas (periodos, comparaciones, usuarios exactos de GA4, scorecard) | `07_Consultas.gs`, `08_API.gs` | `lib/motor/gs/` — **el mismo código**, ejecutado en Node |
| Extractores (HubSpot, GA4, Google Ads, LinkedIn) | `02`–`05` .gs y script de Ads | `lib/conectores/` (portados a TypeScript, misma lógica) |
| Unificación | `06_Unificar.gs` | `lib/unificar.ts` (se aplica al leer) |
| Hoja de Google | pestañas `raw_*`, `usuarios`, `narrativas`… | Supabase (Postgres), `supabase/migrations/001_esquema.sql` |

Como el motor es el mismo archivo, los números de ambas plataformas son idénticos.

## Cómo funciona una conexión

1. En el portal: **Conexiones › Conectar** (HubSpot, Google, LinkedIn página, LinkedIn Ads).
2. La persona inicia sesión en la plataforma y acepta los permisos (solo lectura).
3. Vuelve a `/api/oauth/callback`; el servidor guarda los tokens **cifrados** (AES-256-GCM) y lista sus cuentas (portal de HubSpot, propiedades GA4, cuentas de Ads, páginas).
4. Elige las cuentas y pulsa **Cargar 2 años**. Desde ahí, **Vercel Cron** actualiza todo cada noche (`/api/cron/sync`).

## Estructura

```
api/rpc.ts              Punto único del portal (mismo contrato que doPost del piloto + acciones de conexiones)
api/oauth/callback.ts   Regreso de OAuth
api/cron/sync.ts        Sincronización diaria
api/config.ts           Configuración pública del portal
lib/motor/              Motor del piloto (.gs) + adaptador de datos
lib/conectores/         hubspot.ts, google.ts, linkedin.ts (+ tipos e índice)
lib/conexiones.ts       Inicio/fin de OAuth, cuentas, tokens siempre vigentes
lib/sync.ts             Extraer → reemplazar ventana en filas_fuente
lib/acciones.ts         Acciones del portal (dos pasadas para usuarios exactos de GA4)
public/                 Portal (copia del piloto) + conexiones.js
supabase/migrations/    Esquema
tests/                  npm test
```

Puesta en marcha: ver [`docs/PUESTA_EN_MARCHA.md`](docs/PUESTA_EN_MARCHA.md).
