/* =========================================================================
   REELFLIX · Servidor intermedio (Cloudflare Workers, gratis)
   Guarda las claves de TMDB y YouTube en secreto y responde a la app.
   Las claves NO van en este archivo: se ponen en Cloudflare como
   variables secretas llamadas TMDB_KEY y YT_KEY.
   Opcional: un espacio KV llamado CACHE para compartir resultados entre
   todos los usuarios y gastar mucha menos cuota de YouTube.
   Opcional: una base D1 llamada DB para el contador de uso (anónimo:
   solo cuenta cuántas veces pasa cada cosa por día, sin datos personales).
   ========================================================================= */
const ORIGINS = ['https://leonardorey1.github.io'];          // solo la web de REELFLIX
const YT_PATHS = ['search', 'videos', 'playlists', 'playlistItems'];
const TTL = {tmdb: 6 * 3600, yt: 24 * 3600};                 // segundos en caché
// Lo único que se puede contar (todo lo demás se ignora)
const EVENTOS = ['abrir', 'nuevo', 'abrir_instalada', 'abrir_apk', 'llego_qr', 'instalo',
  'compartio', 'ver', 'fallo_video', 'minidrama', 'desbloqueo', 'anuncio'];
const ZONA = 'America/Bogota';
let tablaLista = false;

export default {
  // Si algo falla adentro, se responde con el motivo (y con CORS) en vez de caerse sin explicación
  async fetch(req, env) {
    try { return await manejar(req, env); }
    catch (e) {
      const origin = req.headers.get('Origin') || '';
      return json({error: {errors: [{reason: 'servidor'}], message: String(e && e.message || e)}}, 502,
        {'Access-Control-Allow-Origin': ORIGINS.includes(origin) ? origin : ORIGINS[0], 'Vary': 'Origin'});
    }
  }
};

async function manejar(req, env) {
  {
    const origin = req.headers.get('Origin') || '';
    const okOrigin = ORIGINS.includes(origin) || /^http:\/\/localhost(:\d+)?$/.test(origin);
    const cors = {
      'Access-Control-Allow-Origin': okOrigin ? origin : ORIGINS[0],
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Max-Age': '86400',
      'Vary': 'Origin',
    };
    if (req.method === 'OPTIONS') return new Response(null, {headers: cors});
    const url = new URL(req.url);
    if (url.pathname === '/' || url.pathname === '/estado')
      return json({ok: true, tmdb: !!env.TMDB_KEY, youtube: !!env.YT_KEY, cache: !!env.CACHE, contador: !!env.DB}, 200, cors);
    if (url.pathname === '/contar') return contar(req, env, okOrigin, cors);
    if (url.pathname === '/estadisticas') return estadisticas(url, env, cors);
    if (req.method !== 'GET') return json({error: 'Método no permitido'}, 405, cors);
    if (!okOrigin) return json({error: 'Origen no permitido'}, 403, cors);

    let target, kind;
    const params = new URLSearchParams(url.search);
    params.delete('api_key'); params.delete('key');
    if (url.pathname.startsWith('/tmdb/')) {
      if (!env.TMDB_KEY) return json({error: 'Falta TMDB_KEY'}, 500, cors);
      const path = url.pathname.slice('/tmdb'.length);
      if (!/^\/[\w\/-]+$/.test(path)) return json({error: 'Ruta no válida'}, 400, cors);
      kind = 'tmdb';
      params.sort();
      target = 'https://api.themoviedb.org/3' + path + '?' + params + '&api_key=' + encodeURIComponent(env.TMDB_KEY);
    } else if (url.pathname.startsWith('/yt/')) {
      if (!env.YT_KEY) return json({error: {errors: [{reason: 'nokey'}]}}, 500, cors);
      const path = url.pathname.slice('/yt/'.length);
      if (!YT_PATHS.includes(path)) return json({error: 'Ruta no válida'}, 400, cors);
      kind = 'yt';
      params.sort();
      target = 'https://www.googleapis.com/youtube/v3/' + path + '?' + params + '&key=' + encodeURIComponent(env.YT_KEY);
    } else return json({error: 'No encontrado'}, 404, cors);

    // Caché compartida (la clave de caché nunca incluye las claves secretas)
    let ck = kind + ':' + url.pathname + '?' + params;
    // KV no acepta claves de más de 512 bytes: las largas se guardan por su resumen SHA-256
    if (new TextEncoder().encode(ck).length > 400) {
      const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ck));
      ck = kind + ':h:' + [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('');
    }
    if (env.CACHE) {
      const hit = await env.CACHE.get(ck);
      if (hit) return new Response(hit, {headers: {...cors, 'Content-Type': 'application/json; charset=utf-8', 'X-Cache': 'HIT'}});
    }
    const headers = {'Accept': 'application/json'};
    if (kind === 'yt') headers['Referer'] = ORIGINS[0] + '/';
    const r = await fetch(target, {headers});
    const out = {...cors, 'Content-Type': 'application/json; charset=utf-8', 'X-Cache': 'MISS'};
    // Respuestas muy grandes: se pasan tal cual, sin leerlas ni guardarlas (evita pasar el límite gratuito)
    if (+(r.headers.get('Content-Length') || 0) > 2e5) return new Response(r.body, {status: r.status, headers: out});
    const body = await r.text();
    if (r.ok && env.CACHE && body.length < 2e5) {
      try { await env.CACHE.put(ck, body, {expirationTtl: TTL[kind]}); } catch {}
    }
    return new Response(body, {status: r.status, headers: out});
  }
}

/* ---------- Contador de uso ---------- */
async function tabla(env) {
  if (tablaLista) return;
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS conteo (dia TEXT NOT NULL, evento TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (dia, evento))').run();
  tablaLista = true;
}
const hoy = (d = new Date()) => d.toLocaleDateString('sv', {timeZone: ZONA});

async function contar(req, env, okOrigin, cors) {
  if (req.method !== 'POST') return json({error: 'Método no permitido'}, 405, cors);
  if (!okOrigin) return json({error: 'Origen no permitido'}, 403, cors);
  if (!env.DB) return json({ok: false, error: 'Falta la base DB'}, 200, cors);
  const url = new URL(req.url);
  const evs = [...new Set((url.searchParams.get('e') || '').split(','))].filter(e => EVENTOS.includes(e)).slice(0, 6);
  if (!evs.length) return json({ok: false}, 400, cors);
  await tabla(env);
  const dia = hoy();
  const st = env.DB.prepare('INSERT INTO conteo (dia, evento, n) VALUES (?, ?, 1) ON CONFLICT (dia, evento) DO UPDATE SET n = n + 1');
  await env.DB.batch(evs.map(e => st.bind(dia, e)));
  return json({ok: true}, 200, cors);
}

async function estadisticas(url, env, cors) {
  if (!env.DB) return json({ok: false, error: 'Falta la base DB'}, 200, cors);
  // Si pones una variable secreta CLAVE_STATS, solo se ven con ?clave=...
  if (env.CLAVE_STATS && url.searchParams.get('clave') !== env.CLAVE_STATS) return json({ok: false, error: 'clave'}, 401, cors);
  await tabla(env);
  const dias = Math.min(Math.max(parseInt(url.searchParams.get('dias')) || 30, 1), 365);
  const desde = hoy(new Date(Date.now() - (dias - 1) * 864e5));
  const {results} = await env.DB.prepare('SELECT dia, evento, n FROM conteo WHERE dia >= ? ORDER BY dia DESC').bind(desde).all();
  return json({ok: true, hoy: hoy(), desde, filas: results}, 200, {...cors, 'Cache-Control': 'no-store'});
}

function json(o, status, cors) {
  return new Response(JSON.stringify(o), {status, headers: {...cors, 'Content-Type': 'application/json; charset=utf-8'}});
}
