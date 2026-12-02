/* =========================================================================
   REELFLIX · Servidor intermedio (Cloudflare Workers, gratis)
   Guarda las claves de TMDB y YouTube en secreto y responde a la app.
   Las claves NO van en este archivo: se ponen en Cloudflare como
   variables secretas llamadas TMDB_KEY y YT_KEY.
   Opcional: un espacio KV llamado CACHE para compartir resultados entre
   todos los usuarios y gastar mucha menos cuota de YouTube.
   ========================================================================= */
const ORIGINS = ['https://leonardorey1.github.io'];          // solo la web de REELFLIX
const YT_PATHS = ['search', 'videos', 'playlists', 'playlistItems'];
const TTL = {tmdb: 6 * 3600, yt: 24 * 3600};                 // segundos en caché

export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin') || '';
    const okOrigin = ORIGINS.includes(origin) || /^http:\/\/localhost(:\d+)?$/.test(origin);
    const cors = {
      'Access-Control-Allow-Origin': okOrigin ? origin : ORIGINS[0],
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Max-Age': '86400',
      'Vary': 'Origin',
    };
    if (req.method === 'OPTIONS') return new Response(null, {headers: cors});
    const url = new URL(req.url);
    if (url.pathname === '/' || url.pathname === '/estado')
      return json({ok: true, tmdb: !!env.TMDB_KEY, youtube: !!env.YT_KEY, cache: !!env.CACHE}, 200, cors);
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
    const ck = kind + ':' + url.pathname + '?' + params;
    if (env.CACHE) {
      const hit = await env.CACHE.get(ck);
      if (hit) return new Response(hit, {headers: {...cors, 'Content-Type': 'application/json; charset=utf-8', 'X-Cache': 'HIT'}});
    }
    const headers = {'Accept': 'application/json'};
    if (kind === 'yt') headers['Referer'] = ORIGINS[0] + '/';
    const r = await fetch(target, {headers});
    const body = await r.text();
    if (r.ok && env.CACHE && body.length < 2e6) {
      try { await env.CACHE.put(ck, body, {expirationTtl: TTL[kind]}); } catch {}
    }
    return new Response(body, {status: r.status, headers: {...cors, 'Content-Type': 'application/json; charset=utf-8', 'X-Cache': 'MISS'}});
  }
};

function json(o, status, cors) {
  return new Response(JSON.stringify(o), {status, headers: {...cors, 'Content-Type': 'application/json; charset=utf-8'}});
}
