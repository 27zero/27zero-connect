/** fetch con reintentos para 429 y 5xx; devuelve JSON. Equivale a fetchJson_ del piloto. */
export async function fetchJson(url: string, init: RequestInit = {}): Promise<any> {
  for (let intento = 0; ; intento++) {
    const r = await fetch(url, init);
    if (r.ok) { const t = await r.text(); return t ? JSON.parse(t) : {}; }
    if ((r.status === 429 || r.status >= 500) && intento < 3) { await new Promise(s => setTimeout(s, 2000 * (intento + 1))); continue; }
    const cuerpo = (await r.text()).slice(0, 300);
    const e: any = new Error(`HTTP ${r.status} en ${url.split('?')[0]}: ${cuerpo}`);
    e.status = r.status;
    throw e;
  }
}

/** POST application/x-www-form-urlencoded (intercambio de tokens OAuth). */
export function postForm(url: string, campos: Record<string, string>): Promise<any> {
  return fetchJson(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' }, body: new URLSearchParams(campos).toString() });
}
