# Puesta en marcha

Orden recomendado. Cada paso deja algo funcionando; HubSpot es el primero porque no requiere aprobación.

## 1. Supabase (base de datos)
1. Crea un proyecto en supabase.com (región: `us-east-1`, cerca de Vercel).
2. **SQL Editor** › pega y ejecuta `supabase/migrations/001_esquema.sql`.
   Crea las tablas, los clientes 27zero y Doctums y el usuario admin `junior@27zero.agency`.
3. **Project Settings › API**: copia `Project URL` → `SUPABASE_URL` y la clave `service_role` → `SUPABASE_SERVICE_ROLE_KEY`.
   La `service_role` es secreta: solo va en Vercel.

## 2. Vercel
1. **Add New › Project** › importa `27zero/27zero-connect`. Sin framework (Other). Directorio de salida: `public`.
2. Variables de entorno (ver `.env.example`): `URL_BASE`, `SUPABASE_*`, `TOKEN_KEY` (`openssl rand -base64 32`), `CRON_SECRET`.
3. Despliega. El dominio queda tipo `https://27zero-connect.vercel.app` → ponlo en `URL_BASE`.

## 3. Google (inicio de sesión + GA4 + Google Ads)
1. Google Cloud › proyecto nuevo **27zero Connect**.
2. **APIs y servicios › Biblioteca**: habilita *Google Analytics Data API*, *Google Analytics Admin API* y *Google Ads API*.
3. **Pantalla de consentimiento OAuth**: tipo *Externo*, nombre *27zero Connect*, dominio y política de privacidad.
   Ámbitos: `analytics.readonly` y `adwords`. Mientras no esté verificada, agrega a los clientes como *usuarios de prueba* (máx. 100).
4. **Credenciales › ID de cliente OAuth (Aplicación web)**:
   - Orígenes autorizados: `https://27zero-connect.vercel.app`
   - URI de redirección: `https://27zero-connect.vercel.app/api/oauth/callback`
   - Copia → `GOOGLE_CLIENT_ID` y `GOOGLE_OAUTH_CLIENT_SECRET`.
5. Producción: solicita la **verificación de la app** (marca + ámbitos). El de Google Ads es *restringido*.
6. Google Ads: en el MCC de 27zero › Centro de API › token de desarrollador → `GOOGLE_ADS_DEVELOPER_TOKEN` cuando tenga acceso *Basic*
   (con la verificación de marca hecha, Google lo revisa en minutos). Sin token, Google conecta solo GA4.

## 4. HubSpot
1. Cuenta de desarrollador de HubSpot › **app nueva** con autenticación **OAuth**, distribución *privada* (hasta 10 cuentas) o *marketplace* sin publicar (hasta 25).
2. Redirect URL: `https://27zero-connect.vercel.app/api/oauth/callback`.
3. Ámbitos: `oauth`, `crm.objects.contacts.read`, `crm.objects.deals.read`, `crm.schemas.deals.read`.
4. Copia → `HUBSPOT_CLIENT_ID` y `HUBSPOT_CLIENT_SECRET`. Quien conecta debe ser *Super Admin* del portal del cliente.

## 5. LinkedIn (dos apps)
LinkedIn exige que la *Community Management API* esté sola en su app:
- **App 1 (página)**: producto *Community Management API* → `LINKEDIN_PAGE_CLIENT_ID/SECRET`.
- **App 2 (Ads)**: producto *Advertising API* → `LINKEDIN_ADS_CLIENT_ID/SECRET`.
En ambas, *Authorized redirect URL*: `https://27zero-connect.vercel.app/api/oauth/callback`.
El nivel *Development* sirve para probar (500 llamadas/día, 12 meses). Para muchos clientes hay que pedir **Standard** (formulario + video del flujo de conexión).

## 6. Primera prueba
1. Entra al portal con `junior@27zero.agency` › cliente **Doctums** › **Conexiones** › **Conectar HubSpot**.
2. Al volver, pulsa **Cargar 2 años** y luego abre el resumen mensual.
3. Compara noviembre con el portal actual: deben coincidir (mismo motor).

## Pendientes conocidos
- Rendimiento: cada consulta carga todas las filas del cliente (~25k por cliente en 2 años). Siguiente paso: caché por versión de datos.
- Competencia de LinkedIn: la tabla `linkedin_competidores` existe; falta conectar la lectura quincenal.
- Alta de clientes nuevos desde el portal (hoy: insertar en la tabla `clientes`).
