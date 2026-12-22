/** Variables de entorno (Vercel › Settings › Environment Variables). Ninguna va en el código. */
export function env(nombre: string): string {
  const v = process.env[nombre];
  if (!v) throw new Error(`Falta la variable de entorno ${nombre}.`);
  return v;
}
export const URL_BASE = () => (process.env.URL_BASE || 'http://localhost:3000').replace(/\/$/, '');
export const ZONA = 'America/Bogota';
