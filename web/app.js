/* REELFLIX — lógica de la app */
{
/* ---------- Configuración ---------- */
const KKEY = 'reelflix-tmdb';
let TMDB_KEY = (() => { try { return localStorage.getItem(KKEY) || ''; } catch { return ''; } })();
const API = 'https://api.themoviedb.org/3';
// Servidor intermedio (config.js): guarda las claves en secreto para que nadie tenga que pegarlas
const SERVER = String(window.REELFLIX_SERVER || '').trim().replace(/\/+$/, '');
/* Contador de uso anónimo: solo suma "cuántas veces" por día en el servidor.
   No envía nombres, correos, ubicación, identificadores ni qué se ve. */
const STAT_SENT = new Set();
// ¿Primera vez en este celular? (se mira antes de que la app guarde nada)
const STAT_NEW = (() => { try { return !localStorage.getItem('reelflix-stat') && !Object.keys(localStorage).some(k => /^reelflix-(lista|minip|miniset|tmdb|yt|install-no)/.test(k)); } catch { return false; } })();
function stat(e, once){
  if (!SERVER || !/^https:/.test(location.protocol) && !window.REELFLIX_STAT_TEST) return;
  if (once) { if (STAT_SENT.has(once)) return; STAT_SENT.add(once); }
  try { fetch(SERVER + '/contar?e=' + encodeURIComponent(e), {method:'POST', keepalive:true}).catch(() => {}); } catch {}
}
window.ReelflixStat = e => stat(e);
const IMG = 'https://image.tmdb.org/t/p/';
const LANG = 'es-MX';
const REGION = 'CO';
const KEY = 'reelflix-lista';
const NOISE = '10763|10764|10767'; // noticias, reality y talk shows fuera

const PLATFORMS = [
  {n:'Tubi', g:['#2a5cff','#0b1f66'], d:'Gran catálogo', url:'https://tubitv.com', s:q=>'https://tubitv.com/search/'+encodeURIComponent(q)},
  {n:'Pluto TV', g:['#1d4fd6','#081640'], d:'Canales en vivo', url:'https://pluto.tv'},
  {n:'ViX', g:['#3a7bff','#0a2a7a'], d:'Novelas latinas', url:'https://vix.com'},
  {n:'RTVC Play', g:['#3d7bff','#0c2a6e'], d:'Series colombianas', url:'https://www.rtvcplay.co'},
  {n:'Plex', g:['#2f6fe0','#0a1d55'], d:'Series con anuncios', url:'https://watch.plex.tv'},
  {n:'Canela.TV', g:['#5b8cff','#16307a'], d:'En español', url:'https://www.canela.tv'},
];

/* Categorías del catálogo: filas en Inicio y tarjetas de género */
const CATS = [
  {t:'Gratis en Colombia', c:'#1f6bff', free:true, p:{watch_region:REGION, with_watch_monetization_types:'free|ads'}},
  {t:'Miniseries gratis', c:'#2b59c3', free:true, p:{with_type:2, watch_region:REGION, with_watch_monetization_types:'free|ads'}},
  {t:'Miniseries populares', c:'#3f8cff', p:{with_type:2}},
  {t:'Novelas colombianas', c:'#3569e0', p:{with_origin_country:'CO'}},
  {t:'Películas completas', c:'#1f6bff', movie:true, yt:'película completa en español latino'},
  {t:'Novelas mexicanas', c:'#1d4fa8', p:{with_origin_country:'MX'}},
  {t:'Series españolas', c:'#0f3a8a', p:{with_origin_country:'ES'}},
  {t:'Series argentinas', c:'#163f99', p:{with_origin_country:'AR'}},
  {t:'Películas colombianas', c:'#3569e0', movie:true, yt:'película colombiana completa'},
  {t:'Películas mexicanas', c:'#1d4fa8', movie:true, yt:'película mexicana completa'},
  {t:'Comedias en película', c:'#2f7fd8', movie:true, yt:'película de comedia completa en español latino'},
  {t:'Películas de suspenso', c:'#2a66d9', movie:true, yt:'película de suspenso completa en español latino'},
  {t:'Crimen y narcoseries', c:'#2a66d9', p:{with_genres:'80|9648'}},
  {t:'Comedia', c:'#2f7fd8', p:{with_genres:35}},
  {t:'Documentales', c:'#1b4fb8', p:{with_genres:99}},
  {t:'Las mejor calificadas', c:'#3d7bff', p:{sort_by:'vote_average.desc', 'vote_count.gte':100}},
];

/* ---------- Utilidades ---------- */
const IN_APP = /ReelflixApp/.test(navigator.userAgent);
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const grad = (a, b) => `linear-gradient(135deg,${a},${b})`;
const img = (size, path) => path ? IMG + size + path : '';
const year = d => d ? String(d).slice(0, 4) : '';
const hostOf = url => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; } };
const fmt = t => { t = Math.floor(t || 0); const h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s = t % 60;
  return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s).padStart(2, '0'); };
const debounce = (f, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => f(...a), ms); }; };

/* ---------- TMDB ---------- */
const memo = new Map();
let apiBroken = false;
async function tmdb(path, params = {}, lang = LANG){
  if (!TMDB_KEY && !SERVER) { const e = new Error('sin clave'); e.status = 'nokey'; throw e; }
  const u = new URL(TMDB_KEY ? API + path : SERVER + '/tmdb' + path);
  if (TMDB_KEY) u.searchParams.set('api_key', TMDB_KEY);
  u.searchParams.set('language', lang);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  const k = u.toString();
  if (memo.has(k)) return memo.get(k);
  try { const c = sessionStorage.getItem(k); if (c) { const j = JSON.parse(c); memo.set(k, j); return j; } } catch {}
  const r = await fetch(u);
  if (!r.ok) { const e = new Error('TMDB ' + r.status); e.status = r.status; throw e; }
  const j = await r.json();
  memo.set(k, j);
  try { sessionStorage.setItem(k, JSON.stringify(j)); } catch {}
  return j;
}
function apiFail(e){
  if (apiBroken) return;
  apiBroken = true;
  if (e && (e.status === 401 || e.status === 'nokey')) { keySetup(e.status === 401); return; }
  const w = $('#apiWarn');
  w.textContent = 'No se pudo cargar el catálogo. Revisa tu internet.';
  w.hidden = false;
}
function keySetup(bad){
  const k = $('#keyBox');
  $('#keyTitle').textContent = bad ? 'La clave del catálogo no funciona' : 'Activa el catálogo de series';
  $('#keyText').textContent = bad
    ? 'Revisa que la “Clave de la API” de TMDB esté bien copiada (32 letras y números) y pégala otra vez.'
    : 'Pega una sola vez tu “Clave de la API” de TMDB para ver portadas, fichas y dónde ver cada serie gratis en Colombia. Se guarda solo en este teléfono.';
  k.hidden = false;
}
function saveKey(v){
  v = String(v || '').trim();
  if (!/^[0-9a-f]{32}$/i.test(v)) return false;
  try { localStorage.setItem(KKEY, v); } catch {}
  TMDB_KEY = v;
  try { sessionStorage.clear(); } catch {}
  location.reload();
  return true;
}
$('#keyForm').addEventListener('submit', e => {
  e.preventDefault();
  if (!saveKey($('#keyIn').value)) $('#keyMsg').textContent = 'Esa clave no tiene el formato correcto: debe tener 32 letras y números, sin espacios.';
});
$('#keyChange').addEventListener('click', () => { apiBroken = false; keySetup(false); go('inicio'); setTimeout(() => $('#keyIn').focus(), 100); });
let seasonEps = [];
const epSkeleton = () => '<div class="epi sk" aria-hidden="true"></div>'.repeat(4);
const discover = (p, page = 1) => tmdb('/discover/tv', {sort_by:'popularity.desc', without_genres:NOISE, include_adult:'false', with_original_language:'es', page, ...p});
const discoverMovies = (p, page = 1) => tmdb('/discover/movie', {sort_by:'popularity.desc', include_adult:'false', with_original_language:'es', 'vote_count.gte':5, page, ...p});
/* Películas: se adaptan a los mismos campos que las series para reutilizar pósters y filas */
const normMovie = m => ({...m, name:m.title, original_name:m.original_title, first_air_date:m.release_date, isMovie:true});
const cleanMovies = arr => (arr || []).filter(m => m && m.title && m.overview && m.original_language === 'es' && !m.adult).map(normMovie);
const catItems = (c, r) => c.yt ? r.results : c.movie ? cleanMovies(r.results) : clean(r.results);
const catFetch = (c, page) => c.yt ? ytMovies(c.yt).then(results => ({page:1, total_pages:1, results})) : c.movie ? discoverMovies(c.p, page) : discover(c.p, page);

/* ---------- Mi lista (datos) ---------- */
function load(){ try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } }
function save(){
  const s = JSON.stringify(list);
  try { localStorage.setItem(KEY, s); }
  catch { try { for (const k of Object.keys(localStorage)) if (k.startsWith('reelflix-ytc-')) localStorage.removeItem(k); localStorage.setItem(KEY, s); } catch {} }
}
let list = load();
let uid = Date.now();
for (const it of list) if (!it.id) it.id = String(uid++);
save();
const byId = id => list.find(i => i.id === id);
const byTmdb = tid => list.find(i => i.tmdb === +tid);
const byMovie = mid => list.find(i => i.movie === +mid);
function toggleList(s){
  const ex = byTmdb(s.id);
  if (ex) { list = list.filter(i => i !== ex); save(); return false; }
  list.unshift({id:String(uid++), t:s.name, tmdb:s.id, poster:s.poster_path || null, backdrop:s.backdrop_path || null});
  save(); return true;
}
function toggleMovie(m){
  const ex = byMovie(m.id);
  if (ex) { list = list.filter(i => i !== ex); save(); return false; }
  list.unshift({id:String(uid++), t:m.title || m.name, movie:m.id, poster:m.poster_path || null, backdrop:m.backdrop_path || null});
  save(); return true;
}

/* ---------- Pósters ---------- */
function posterHTML(s, free){
  const p = img('w342', s.poster_path);
  return `<button class="poster${p ? '' : ' noimg'}" data-${s.isMovie ? 'peli' : 'serie'}="${+s.id}" aria-label="${esc(s.name)}">
    ${p ? `<img src="${esc(p)}" alt="" loading="lazy">` : ''}
    ${free ? '<span class="fr">GRATIS</span>' : ''}
    <span class="pt">${esc(s.name)}</span></button>`;
}
const skeleton = n => Array.from({length:n}, () => '<div class="poster sk" aria-hidden="true"></div>').join('');
const clean = arr => (arr || []).filter(s => s && s.name && s.overview && s.original_language === 'es' && !(s.genre_ids || []).some(g => [10763, 10764, 10767].includes(g)));
const LANGS = {es:'Español', en:'Inglés', ko:'Coreano', tr:'Turco', pt:'Portugués', fr:'Francés', it:'Italiano', de:'Alemán', ja:'Japonés', zh:'Chino', hi:'Hindi', ar:'Árabe', ru:'Ruso', sv:'Sueco', da:'Danés', no:'Noruego', nl:'Neerlandés', pl:'Polaco', th:'Tailandés', fi:'Finlandés', he:'Hebreo', cn:'Cantonés', tl:'Tagalo', id:'Indonesio'};
const langName = c => LANGS[c] || 'Otro idioma';

/* ---------- Navegación con historial ---------- */
let current = null, playing = false, view = '';
const scrollPos = {};
try { history.scrollRestoration = 'manual'; } catch {}   // la app decide la posición al volver
const TITLE0 = document.title;
function show(v){
  if (v === 'ver' && !current) v = 'lista';
  if (v === 'feed' && !feedItems.length) v = 'mini';
  let sec = v, tab = v;
  if (v.startsWith('serie-') || v.startsWith('peli-')) { sec = 'serie'; tab = 'inicio'; }
  else if (v.startsWith('genero-')) { sec = 'buscar'; tab = 'buscar'; }
  else if (v === 'ver') { sec = 'lista'; tab = 'lista'; }
  else if (v === 'feed') { sec = 'mini'; tab = 'mini'; }
  else if (v === 'clasicos') { tab = 'inicio'; }
  else if (!['inicio', 'buscar', 'lista', 'mini', 'anime'].includes(v)) { sec = tab = 'inicio'; }
  for (const b of document.querySelectorAll('[aria-current]')) if (b.dataset.v) b.setAttribute('aria-current', b.dataset.v === tab);
  for (const s of ['inicio', 'buscar', 'serie', 'lista', 'mini', 'anime', 'clasicos']) $('#v-' + s).hidden = s !== sec;
  if (v === 'feed' && feedItems.length) openFeed(); else closeFeed();
  $('#v-lista').classList.toggle('watching', v === 'ver');
  if (v !== 'ver') stopPlayer();
  if (sec !== 'serie') { stopTrailer(); document.title = TITLE0; }
  renderLists();
  window.scrollTo(0, (v === 'inicio' || v === 'buscar' || v.startsWith('genero-')) && scrollPos[v] ? scrollPos[v] : 0);
  view = v;
  if (v === 'ver' && !playing) startPlayer(current);
  if (IN_APP) $('#extLink').textContent = '¿No carga? Ábrelo en el visor de REELFLIX ↗';
  if (v.startsWith('serie-')) loadSerie(+v.slice(6));
  if (v.startsWith('peli-')) loadMovie(+v.slice(5));
  if (v === 'buscar') { $('#bTitle').textContent = 'Buscar'; if ($('#q').value.trim()) doSearch($('#q').value); else { $('#sRes').innerHTML = ''; $('#ytSearch').innerHTML = ''; } setTimeout(() => $('#q').focus({preventScroll:true}), 50); }
  if (v.startsWith('genero-')) loadGenre(+v.slice(7));
  if (v === 'mini') loadMini();
  if (v === 'anime') loadAnime();
  if (v === 'clasicos') loadClasicos();
}
function go(v){ if (location.hash.slice(1) === v) show(v); else location.hash = v; }
addEventListener('hashchange', () => show(location.hash.slice(1) || 'inicio'));
document.addEventListener('click', e => {
  const b = e.target.closest('[data-v]'); if (b) { go(b.dataset.v); return; }
  const s = e.target.closest('[data-serie]'); if (s) { go('serie-' + s.dataset.serie); return; }
  const pm = e.target.closest('[data-peli]'); if (pm) { go('peli-' + pm.dataset.peli); return; }
  const g = e.target.closest('[data-g]'); if (g) { go('genero-' + g.dataset.g); return; }
});
addEventListener('scroll', () => { $('#top').classList.toggle('solid', scrollY > 40); if (view) scrollPos[view] = scrollY; }, {passive:true});

/* ---------- Portada giratoria ---------- */
let heroItems = [], heroIdx = 0, heroTimer = null;
function setHero(i){
  if (!heroItems.length) return;
  heroIdx = (i + heroItems.length) % heroItems.length;
  const s = heroItems[heroIdx];
  const bg = $('#hbg');
  bg.classList.remove('on');
  const pic = new Image();
  pic.onload = () => { if (heroItems[heroIdx] !== s) return; bg.style.backgroundImage = `url("${pic.src}")`; bg.classList.add('on'); };
  pic.src = img(innerWidth > 900 ? 'w1280' : 'w780', s.backdrop_path);
  $('#reels').hidden = true;
  $('#hBadge').textContent = 'TENDENCIA EN REELFLIX';
  $('#hTitle').textContent = s.name;
  $('#hMeta').innerHTML = [
    s.vote_average ? `<span class="rt">★ ${s.vote_average.toFixed(1)}</span>` : '',
    year(s.first_air_date) ? `<span>${esc(year(s.first_air_date))}</span>` : '',
    s.original_language ? `<span class="chip">${esc(langName(s.original_language))}</span>` : ''
  ].join('');
  $('#hText').textContent = s.overview || '';
  const inL = byTmdb(s.id);
  $('#hCta').innerHTML = `<button class="btn w" data-serie="${+s.id}"><svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M7 4v16l13-8z"/></svg> Ver detalles</button>
    <button class="btn b" id="hAdd">${inL ? '✓ En mi lista' : '+ Mi lista'}</button>`;
  $('#hAdd').onclick = () => { const on = toggleList(s); $('#hAdd').textContent = on ? '✓ En mi lista' : '+ Mi lista'; renderLists(); };
  $('#hDots').innerHTML = heroItems.map((_, j) => `<button aria-label="Destacado ${j + 1}" aria-current="${j === heroIdx}" data-h="${j}"></button>`).join('');
}
$('#hDots').addEventListener('click', e => { const d = e.target.closest('[data-h]'); if (d) { setHero(+d.dataset.h); restartHero(); } });
function restartHero(){ clearInterval(heroTimer); if (!matchMedia('(prefers-reduced-motion: reduce)').matches) heroTimer = setInterval(() => { if (view === 'inicio' && !document.hidden) setHero(heroIdx + 1); }, 8000); }
async function loadHero(){
  try {
    const r = await tmdb('/trending/tv/week');
    heroItems = clean(r.results).filter(s => s.backdrop_path);
    if (heroItems.length < 3) { const pop = await discover({}); heroItems = heroItems.concat(clean(pop.results).filter(s => s.backdrop_path && !heroItems.some(h => h.id === s.id))); }
    heroItems = heroItems.slice(0, 6);
    if (heroItems.length) { setHero(0); restartHero(); }
  } catch (e) { apiFail(e); }
}

/* ---------- Filas del catálogo ---------- */
function buildRows(){
  $('#catRows').innerHTML = CATS.map((c, i) => `<div class="rowwrap" id="cat${i}">
    <h2>${esc(c.t)}</h2><div class="row">${skeleton(7)}</div></div>`).join('');
  const fill = async i => {
    const c = CATS[i], box = $('#cat' + i);
    try {
      const r = await catFetch(c);
      const items = catItems(c, r);
      if (!items.length) { box.remove(); return; }
      box.querySelector('.row').innerHTML = items.map(s => posterHTML(s, c.free)).join('')
        + `<button class="poster noimg" data-g="${i}"><span class="pt">Ver todo →</span></button>`;
    } catch (e) { box.remove(); if (!c.yt) apiFail(e); }
  };
  // Las 3 primeras filas de una vez; las demás cuando el usuario se acerca (menos datos al abrir)
  const io = 'IntersectionObserver' in window
    ? new IntersectionObserver(es => { for (const en of es) if (en.isIntersecting) { io.unobserve(en.target); fill(+en.target.dataset.i); } }, {rootMargin:'600px 0px'})
    : null;
  CATS.forEach((c, i) => { const box = $('#cat' + i); box.dataset.i = i; if (i < 3 || !io) fill(i); else io.observe(box); });
}


/* ---------- Búsqueda ---------- */
let searchSeq = 0;
async function doSearch(q){
  q = q.trim(); if (q.length < 2) return;
  const seq = ++searchSeq;
  $('#bTitle').textContent = 'Buscar';
  ytSearchBlock(q);
  $('#sRes').innerHTML = `<div class="pgrid">${skeleton(6)}</div>`;
  try {
    const [r, rm] = await Promise.all([tmdb('/search/tv', {query:q, include_adult:'false'}), tmdb('/search/movie', {query:q, include_adult:'false'}).catch(() => ({results:[]}))]);
    if (seq !== searchSeq) return;
    const items = clean(r.results);
    const others = (r.results || []).filter(x => x && x.name && x.overview && x.original_language && x.original_language !== 'es' && x.poster_path && !(x.genre_ids || []).some(g => [10763, 10764, 10767].includes(g)));
    // Películas: solo las que ya se comprobó que se ven completas aquí
    const words = norm(q).split(' ').filter(w => w && !STOP.has(w));
    const inPool = movPool.filter(m => movieOk(m.id) && words.every(w => norm(m.title + ' ' + m.original_title).includes(w))).map(normMovie);
    const movies = inPool.concat((rm.results || []).map(normMovie).filter(m => movieOk(m.id) && !inPool.some(x => x.id === m.id)));
    $('#sRes').innerHTML = (items.length ? '<h2>Series</h2>' + `<div class="pgrid">${items.map(s => posterHTML(s)).join('')}</div>` : '')
      + (others.length ? '<h2>Otras series</h2>' + `<div class="pgrid">${others.map(s => posterHTML(s)).join('')}</div>` : '')
      + '<h2>Películas</h2>' + (movies.length ? `<div class="pgrid">${movies.map(s => posterHTML(s)).join('')}</div>` : '')
      + `<div id="movFind"><button class="btn b sm" type="button" id="movFindBtn">🎬 Buscar “${esc(q)}” completa</button></div>`;
    $('#movFindBtn').onclick = () => findMoviesFor(q);
    $('#sRes').insertAdjacentHTML('beforeend', '<div id="sIa"></div>');
    iaSearch('', 0, 1, q).then(r => {
      if (seq !== searchSeq || !$('#sIa') || !r.items.length) return;
      $('#sIa').innerHTML = '<h2>Clásicos gratis</h2><div class="tgrid">' + iaTilesHTML(r.items) + '</div>';
    }).catch(() => {});
  } catch (e) {
    if (seq !== searchSeq) return;
    apiFail(e);
    $('#sRes').innerHTML = '<div class="empty">Catálogo no disponible. Intenta de nuevo.</div>';
  }
}
async function findMoviesFor(q){
  const box = $('#movFind'); if (!box) return;
  if (!HAS_YT()) { box.innerHTML = ytKeyCard(false); bindYtKey(box, () => findMoviesFor(q)); return; }
  box.innerHTML = '<div class="empty">Buscando películas que se puedan ver aquí…</div>';
  try {
    const ms = (await ytMovies(q + ' película completa')).filter(m => !document.querySelector(`#sRes [data-peli="${m.id}"]`));
    if (!$('#movFind')) return;
    box.innerHTML = ms.length ? `<div class="pgrid">${ms.map(s => posterHTML(s)).join('')}</div>` : '<div class="empty">No hay una copia completa que se pueda ver aquí.</div>';
  } catch (e) { box.innerHTML = `<div class="empty">${ytErrMsg(e)}</div>`; }
}
const liveSearch = debounce(q => { if (view === 'buscar') doSearch(q); }, 400);
$('#q').addEventListener('input', e => { if (!view.startsWith('genero-')) liveSearch(e.target.value); else if (e.target.value.trim().length > 1) go('buscar'); });
$('#sf').addEventListener('submit', e => { e.preventDefault(); if (view !== 'buscar') go('buscar'); else doSearch($('#q').value); $('#q').blur(); });

let genrePage = 1, genreIdx = -1;
async function loadGenre(i, more){
  const c = CATS[i]; if (!c) return go('buscar');
  if (!more) { genreIdx = i; genrePage = 1; $('#sRes').innerHTML = `<div class="pgrid">${skeleton(12)}</div>`; }
  $('#bTitle').textContent = c.t;
  $('#ytSearch').innerHTML = '';
  try {
    const r = await catFetch(c, genrePage);
    if (genreIdx !== i) return;
    const html = catItems(c, r).map(s => posterHTML(s, c.free)).join('');
    let grid = $('#sRes .pgrid');
    if (!more || !grid) { $('#sRes').innerHTML = '<div class="pgrid"></div>'; grid = $('#sRes .pgrid'); }
    grid.insertAdjacentHTML('beforeend', html);
    $('#moreBtn')?.remove();
    if (r.page < r.total_pages && r.page < 20) {
      $('#sRes').insertAdjacentHTML('beforeend', '<div class="acts" style="justify-content:center;margin-top:18px"><button class="btn b" id="moreBtn">Cargar más</button></div>');
      $('#moreBtn').onclick = () => { genrePage++; loadGenre(i, true); };
    }
    if (!grid.children.length) $('#sRes').innerHTML = '<div class="empty">Nada por ahora.</div>';
  } catch (e) { if (c.yt) { $('#sRes').innerHTML = `<div class="empty">${ytErrMsg(e)}</div>`; return; } apiFail(e); $('#sRes').innerHTML = '<div class="empty">Catálogo no disponible.</div>'; }
}

/* ---------- Ficha de serie ---------- */
let serieSeq = 0, serieData = null;
function provLink(p, title, jw){
  const n = p.provider_name.toLowerCase(), q = encodeURIComponent(title);
  if (n.includes('tubi')) return 'https://tubitv.com/search/' + q;
  if (n.includes('crunchyroll')) return 'https://www.crunchyroll.com/es/search?q=' + q;
  if (n.includes('netflix')) return 'https://www.netflix.com/search?q=' + q;
  if (n.includes('youtube')) return 'https://www.youtube.com/results?search_query=' + q;
  if (n.includes('pluto')) return 'https://pluto.tv';
  if (n.includes('vix')) return 'https://vix.com';
  if (n.includes('plex')) return 'https://watch.plex.tv';
  if (n.includes('canela')) return 'https://www.canela.tv';
  return jw || 'https://www.justwatch.com/co';
}
const uniq = arr => { const seen = new Set(); return arr.filter(p => !seen.has(p.provider_id) && seen.add(p.provider_id)); };
function provHTML(arr, title, jw, free){
  return `<div class="prov">${arr.map(p => `<a class="${free ? 'free' : ''}" href="${esc(provLink(p, title, jw))}" target="_blank" rel="noopener">
    ${p.logo_path ? `<img src="${esc(img('w92', p.logo_path))}" alt="" loading="lazy">` : ''}
    <span>${esc(p.provider_name)}</span></a>`).join('')}</div>`;
}
function renderSerieCta(d){
  const it = byTmdb(d.id);
  const trailer = pickTrailer(d);
  const canPlay = it && it.url && embed(it.url);
  const capN = it && (it.n || (it.ep != null ? it.ep + 1 : 0));
  const resume = canPlay && (it.time > 5 || capN);
  $('#dCta').innerHTML = [
    `<button class="btn w" id="dPlay"><svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M7 4v16l13-8z"/></svg> ${resume ? 'Seguir' + (capN ? ' · Cap. ' + capN : '') : 'Ver'}</button>`,
    trailer ? `<button class="btn b" id="dTr">Tráiler</button>` : '',
    `<button class="btn b" id="dAdd">${it ? '✓ Mi lista' : '+ Mi lista'}</button>`
  ].join('');
  $('#dAdd').onclick = () => { const on = toggleList(d); $('#dAdd').textContent = on ? '✓ Mi lista' : '+ Mi lista'; renderSerieCta(d); };
  if (trailer) $('#dTr').onclick = () => playTrailer(trailer);
  $('#dPlay').onclick = () => {
    const cur = byTmdb(d.id);
    if (cur && cur.url && embed(cur.url)) {   // seguir donde iba
      pendingCtx = cur.n && cur.sn === curSeason && seasonEps.length ? {d, season:cur.sn, n:cur.n, eps:seasonEps} : null;
      play(cur.id); return;
    }
    const first = ((d.seasons || []).find(s => s.season_number > 0) || {}).season_number || 1;
    const n = first === curSeason && seasonEps.length ? seasonEps[0].n : 1;
    playEpisode(d, first, n, $('#dPlay'));
  };
}
function pickTrailer(d){
  const v = ((d.videos && d.videos.results) || []).filter(x => x.site === 'YouTube' && /Trailer|Teaser/.test(x.type));
  const pick = v.find(x => x.iso_639_1 === 'es');
  return pick ? pick.key : null;
}
function playTrailer(key){
  $('#trailerBox').innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(key)}?autoplay=1&playsinline=1&rel=0&hl=es&cc_lang_pref=es" title="Tráiler" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>`;
  $('#dTrailer').hidden = false;
  $('#dTrailer').scrollIntoView({behavior:'smooth', block:'center'});
}
function stopTrailer(){ $('#trailerBox').innerHTML = ''; $('#dTrailer').hidden = true; }

async function loadSerie(id){
  const seq = ++serieSeq;
  serieData = null;
  $('#dHead').style.backgroundImage = '';
  $('#dPoster').hidden = true;
  for (const s of ['#dBadge', '#dMeta', '#dCta', '#dOverview', '#dProv', '#dSeasons', '#dEps', '#dCast', '#dSim', '#dMsg', '#ytBox']) $(s).innerHTML = '';
  $('#ovMore')?.remove();
  $('#dHead').classList.add('loading');
  $('#dTitle').innerHTML = '<span class="skl" style="width:70%;height:.9em"></span>';
  $('#dOverview').innerHTML = '<span class="skl"></span><span class="skl" style="width:80%"></span>';
  $('#dEps').innerHTML = epSkeleton();
  ytState = null; seasonEps = [];
  $('#dYtWrap').hidden = true; $('#dOfWrap').hidden = true;
  $('#dYtWrap h2').textContent = 'Más opciones en YouTube';
  let d;
  try {
    d = await tmdb('/tv/' + id, {append_to_response:'videos,credits,recommendations,watch/providers', include_video_language:'es'});
  } catch (e) {
    if (seq !== serieSeq) return;
    $('#dHead').classList.remove('loading');
    apiFail(e);
    $('#dEps').innerHTML = '';
    $('#dTitle').textContent = 'No se pudo cargar esta serie';
    $('#dOverview').textContent = 'Revisa tu conexión e inténtalo de nuevo.';
    return;
  }
  if (seq !== serieSeq) return;
  $('#dHead').classList.remove('loading');
  $('#v-serie').classList.remove('ismovie');
  // Series no habladas en español (anime, por ejemplo): solo se reproduce lo de canales oficiales
  const dub = isDub(d);
  for (const w of ['#dProvWrap', '#dSeasonsWrap', '#dCastWrap', '#dSimWrap']) $(w).hidden = false;
  $('#dOfWrap').hidden = !dub; $('#dOf').innerHTML = '';
  serieData = d;
  const needName = d.original_language !== 'es' && d.name === d.original_name;
  if (!d.overview || needName) {
    try {
      const es = await tmdb('/tv/' + id, {}, 'es-ES');
      if (seq === serieSeq) { if (!d.overview) d.overview = es.overview; if (needName && es.name && es.name !== es.original_name) d.name = es.name; }
    } catch {}
  }
  if (d.backdrop_path) $('#dHead').style.backgroundImage = `url("${img(innerWidth > 900 ? 'w1280' : 'w780', d.backdrop_path)}")`;
  if (d.poster_path) { $('#dPoster').src = img('w342', d.poster_path); $('#dPoster').hidden = false; }
  $('#dTitle').textContent = d.name;
  document.title = d.name + ' — REELFLIX';

  const wp = (d['watch/providers'] && d['watch/providers'].results && d['watch/providers'].results[REGION]) || {};
  const free = uniq([...(wp.free || []), ...(wp.ads || [])]);
  $('#dBadge').innerHTML = `<i>R</i> ${d.type === 'Miniseries' ? 'MINISERIE' : 'SERIE'}${free.length ? ' · <span style="color:var(--free)">GRATIS EN COLOMBIA</span>' : ''}`;
  const seasons = (d.seasons || []).filter(s => s.season_number > 0);
  $('#dMeta').innerHTML = [
    d.vote_average ? `<span class="rt">★ ${d.vote_average.toFixed(1)}</span>` : '',
    year(d.first_air_date) ? `<span>${esc(year(d.first_air_date))}</span>` : '',
    d.original_language ? `<span class="chip">${esc(langName(d.original_language))}</span>` : '',
    d.number_of_seasons ? `<span>${d.number_of_seasons} ${d.number_of_seasons === 1 ? 'temporada' : 'temporadas'}</span>` : '',
    d.number_of_episodes ? `<span>${d.number_of_episodes} capítulos</span>` : '',
    ...(d.genres || []).slice(0, 3).map(g => `<span class="chip">${esc(g.name)}</span>`)
  ].join('');
  const ov = $('#dOverview');
  ov.textContent = d.overview || '';
  $('#ovMore')?.remove();
  ov.classList.toggle('clamp', (d.overview || '').length > 170);
  if (ov.classList.contains('clamp')) { ov.insertAdjacentHTML('afterend', '<button class="ovmore" type="button" id="ovMore">Más</button>'); }
  renderSerieCta(d);
  renderYt(d);

  // En las dobladas se dice dónde está completa de forma legal (también de pago)
  const prov = dub ? uniq([...free, ...(wp.flatrate || [])]) : free;
  $('#dProvH').textContent = dub ? 'Completa en' : 'Gratis en';
  $('#dProvWrap').hidden = !prov.length;
  $('#dProv').innerHTML = prov.length ? provHTML(prov, d.name, wp.link, !dub) : '';
  if (dub) renderOfficial(d);
  const linked = byTmdb(d.id), le = linked && linked.url && embed(linked.url);
  if (le && le.list) $('#dYtWrap').hidden = false;   // ya eligió una lista de YouTube: se muestra

  $('#dSeasonsWrap').hidden = !seasons.length;
  $('#dSeasons').innerHTML = seasons.map((s, i) => `<button data-season="${s.season_number}" aria-current="${i === 0}">${esc(s.name || 'Temporada ' + s.season_number)}</button>`).join('');
  if (seasons.length) loadSeason(id, seasons[0].season_number, seq);

  const cast = ((d.credits && d.credits.cast) || []).slice(0, 15);
  $('#dCastWrap').hidden = !cast.length;
  $('#dCast').innerHTML = cast.map(c => `<div>${c.profile_path ? `<img src="${esc(img('w185', c.profile_path))}" alt="" loading="lazy">` : '<i></i>'}${esc(c.name)}<small>${esc(c.character || '')}</small></div>`).join('');

  const sim = clean(d.recommendations && d.recommendations.results).slice(0, 20);
  $('#dSimWrap').hidden = !sim.length;
  $('#dSim').innerHTML = sim.map(s => posterHTML(s)).join('');
}
/* ---------- Ficha de película ---------- */
let movieData = null;
const runtimeText = m => m ? (m >= 60 ? Math.floor(m / 60) + ' h ' + (m % 60 ? (m % 60) + ' min' : '') : m + ' min').trim() : '';
async function loadMovie(id){
  const seq = ++serieSeq;
  serieData = null; movieData = null;
  $('#dHead').style.backgroundImage = '';
  $('#dPoster').hidden = true;
  for (const s of ['#dBadge', '#dMeta', '#dCta', '#dOverview', '#dProv', '#dSeasons', '#dEps', '#dCast', '#dSim', '#dMsg', '#ytBox']) $(s).innerHTML = '';
  $('#ovMore')?.remove();
  $('#v-serie').classList.add('ismovie');
  $('#dHead').classList.add('loading');
  $('#dTitle').innerHTML = '<span class="skl" style="width:70%;height:.9em"></span>';
  $('#dOverview').innerHTML = '<span class="skl"></span><span class="skl" style="width:80%"></span>';
  for (const w of ['#dYtWrap', '#dSeasonsWrap', '#dProvWrap', '#dOfWrap']) $(w).hidden = true;
  let d;
  try { d = await tmdb('/movie/' + id, {append_to_response:'videos,credits,recommendations,watch/providers', include_video_language:'es'}); }
  catch (e) {
    if (seq !== serieSeq) return;
    $('#dHead').classList.remove('loading'); apiFail(e);
    $('#dTitle').textContent = 'No se pudo cargar esta película'; $('#dOverview').textContent = 'Revisa tu conexión.';
    return;
  }
  if (seq !== serieSeq) return;
  $('#dHead').classList.remove('loading');
  d = normMovie(d);
  if (d.original_language !== 'es' && !movieOk(d.id)) {
    $('#dTitle').textContent = d.name; $('#dOverview').textContent = 'Esta película no es hablada en español.';
    for (const w of ['#dCastWrap', '#dSimWrap']) $(w).hidden = true;
    $('#dCta').innerHTML = `<button class="btn w" data-v="inicio">Volver al inicio</button>`;
    return;
  }
  movieData = d;
  if (d.backdrop_path) $('#dHead').style.backgroundImage = `url("${img(innerWidth > 900 ? 'w1280' : 'w780', d.backdrop_path)}")`;
  if (d.poster_path) { $('#dPoster').src = img('w342', d.poster_path); $('#dPoster').hidden = false; }
  $('#dTitle').textContent = d.name;
  document.title = d.name + ' — REELFLIX';
  const wp = (d['watch/providers'] && d['watch/providers'].results && d['watch/providers'].results[REGION]) || {};
  const free = uniq([...(wp.free || []), ...(wp.ads || [])]);
  $('#dBadge').innerHTML = `<i>R</i> PELÍCULA${movieOk(d.id) ? ' · <span style="color:var(--free)">COMPLETA AQUÍ</span>' : ''}`;
  $('#dMeta').innerHTML = [
    d.vote_average ? `<span class="rt">★ ${d.vote_average.toFixed(1)}</span>` : '',
    year(d.release_date) ? `<span>${esc(year(d.release_date))}</span>` : '',
    d.runtime ? `<span>${esc(runtimeText(d.runtime))}</span>` : '',
    ...(d.genres || []).slice(0, 3).map(g => `<span class="chip">${esc(g.name)}</span>`)
  ].join('');
  const ov = $('#dOverview');
  ov.textContent = d.overview || '';
  ov.classList.toggle('clamp', (d.overview || '').length > 170);
  if (ov.classList.contains('clamp')) ov.insertAdjacentHTML('afterend', '<button class="ovmore" type="button" id="ovMore">Más</button>');
  renderMovieCta(d);
  $('#dProvWrap').hidden = true;   // solo se ofrece lo que se ve dentro de REELFLIX
  void free;
  const cast = ((d.credits && d.credits.cast) || []).slice(0, 15);
  $('#dCastWrap').hidden = !cast.length;
  $('#dCast').innerHTML = cast.map(c => `<div>${c.profile_path ? `<img src="${esc(img('w185', c.profile_path))}" alt="" loading="lazy">` : '<i></i>'}${esc(c.name)}<small>${esc(c.character || '')}</small></div>`).join('');
  const sim = (d.recommendations && d.recommendations.results || []).map(normMovie).filter(m => movieOk(m.id)).slice(0, 20);
  $('#dSimWrap').hidden = !sim.length;
  $('#dSim').innerHTML = sim.map(s => posterHTML(s)).join('');
}
function renderMovieCta(d){
  const it = byMovie(d.id);
  const trailer = pickTrailer(d);
  const resume = it && it.url && embed(it.url) && it.time > 5;
  $('#dCta').innerHTML = [
    `<button class="btn w" id="dPlay"><svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M7 4v16l13-8z"/></svg> ${resume ? 'Seguir' : 'Ver'}</button>`,
    trailer ? `<button class="btn b" id="dTr">Tráiler</button>` : '',
    `<button class="btn b" id="dAdd">${it ? '✓ Mi lista' : '+ Mi lista'}</button>`
  ].join('');
  $('#dAdd').onclick = () => { toggleMovie(d); renderMovieCta(d); renderLists(); };
  if (trailer) $('#dTr').onclick = () => playTrailer(trailer);
  $('#dPlay').onclick = () => playMovie(d, $('#dPlay'));
}
/* Busca la película completa en español en YouTube (reproductor oficial) */
const isoMin = s => { const m = String(s || '').match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/); return m ? (+m[1] || 0) * 60 + (+m[2] || 0) + (+m[3] || 0) / 60 : 0; };
async function findMovie(d){
  const ck = 'mov-' + d.id;
  const c = ytCacheGet(ck); if (c) return c.none ? null : c;
  const r = await ytApi('search', {part:'snippet', type:'video', videoEmbeddable:'true', videoSyndicated:'true', videoDuration:'long', q:d.name + ' película completa en español', maxResults:10, regionCode:REGION, relevanceLanguage:'es', safeSearch:'moderate'});
  const words = norm(d.name).split(' ').filter(w => w && !STOP.has(w));
  const y = year(d.release_date);
  const cands = (r.items || []).map(i => ({id:i.id && i.id.videoId, title:(i.snippet && i.snippet.title) || ''})).filter(v => v.id).map(v => {
    const t = norm(v.title); let sc = 0;
    if (words.length && words.every(w => t.includes(w))) sc += 10;
    if (/pelicula completa|completa/.test(t)) sc += 5;
    if (y && t.includes(y)) sc += 2;
    if (/trailer|resumen|reaccion|avance|promo|escena|momentos|shorts|clip|parte \d|cap(itulo)? \d|explicad/.test(t)) sc -= 15;
    if (BAD_LANG.test(t)) sc -= 30;
    return {...v, score:sc};
  }).filter(v => v.score >= 10).sort((a, b) => b.score - a.score).slice(0, 6);
  let res = null;
  if (cands.length) {
    const info = await playableInfo(cands.map(x => x.id));
    const need = d.runtime ? d.runtime * .6 : 40;   // que sea la película entera, no un pedazo
    const good = cands.filter(x => info[x.id] && info[x.id].min >= need);
    if (good.length) res = {id:good[0].id, title:good[0].title, alts:good.slice(1).map(x => ({id:x.id, title:x.title}))};
  }
  ytCacheSet(ck, res || {none:true});
  return res;
}
async function playMovie(d, btn){
  const cur = byMovie(d.id);
  if (cur && cur.url && embed(cur.url)) { pendingCtx = null; play(cur.id); return; }
  if (busyEp) return;
  busyEp = true; const old = btn.innerHTML; btn.textContent = 'Buscando…';
  try {
    const m = await findMovie(d);
    if (!m) { toast('Esta película no se puede ver completa aquí.'); return; }
    let it = byMovie(d.id); if (!it) { toggleMovie(d); it = byMovie(d.id); }
    it.url = 'https://www.youtube.com/watch?v=' + m.id; it.epTitle = m.title; it.label = ''; it.time = 0; it.dur = 0;
    it.alts = (m.alts || []).slice();
    save(); pendingCtx = null;
    play(it.id);
  } catch (err) { toast(ytErrMsg(err)); }
  finally { busyEp = false; btn.innerHTML = old; }
}

/* ---------- Películas que SÍ se ven dentro de REELFLIX ----------
   Se buscan en YouTube películas completas y solo quedan las que: se dejan poner dentro de otra app,
   son públicas, se ven en Colombia, no piden edad, duran 60 min o más, están en español y
   corresponden a una película real del catálogo (para tener póster y ficha). */
const BADV_K = 'reelflix-badv', POOL_K = 'reelflix-movpool';
const badVids = new Set((() => { try { return JSON.parse(localStorage.getItem(BADV_K)) || []; } catch { return []; } })());
function markBadVideo(id){ badVids.add(id); try { localStorage.setItem(BADV_K, JSON.stringify([...badVids].slice(-300))); } catch {} }
let movPool = (() => { try { return JSON.parse(localStorage.getItem(POOL_K)) || []; } catch { return []; } })();
const movieOk = id => { const c = ytCacheGet('mov-' + id); return !!(c && !c.none && c.id && !badVids.has(c.id)); };
function poolAdd(ms){
  const keep = ({id, title, original_title, original_language, overview, poster_path, backdrop_path, release_date, vote_average}) => ({id, title, original_title, original_language, overview, poster_path, backdrop_path, release_date, vote_average});
  const ids = new Set(ms.map(m => m.id));
  movPool = ms.map(keep).concat(movPool.filter(m => !ids.has(m.id))).slice(0, 400);
  try { localStorage.setItem(POOL_K, JSON.stringify(movPool)); } catch {}
}
function dropMovie(tmdbId){
  ytCacheSet('mov-' + tmdbId, {none:true});
  movPool = movPool.filter(m => m.id !== tmdbId);
  try { localStorage.setItem(POOL_K, JSON.stringify(movPool)); } catch {}
  for (const el of document.querySelectorAll(`[data-peli="${+tmdbId}"]`)) el.remove();
}
async function playableInfo(ids){
  ids = ids.filter(id => id && !badVids.has(id));
  const out = {};
  for (let i = 0; i < ids.length; i += 10) {
    const v = await ytApi('videos', {part:'snippet,contentDetails,status', id:ids.slice(i, i + 10).join(',')});
    for (const x of v.items || []) {
      const st = x.status || {}, cd = x.contentDetails || {}, sn = x.snippet || {}, rr = cd.regionRestriction || {};
      const lang = sn.defaultAudioLanguage || '';
      if (st.embeddable === false || (st.privacyStatus && st.privacyStatus !== 'public')) continue;
      if ((rr.blocked || []).includes(REGION) || (rr.allowed && !rr.allowed.includes(REGION))) continue;
      if (cd.contentRating && cd.contentRating.ytRating === 'ytAgeRestricted') continue;
      if (sn.liveBroadcastContent && sn.liveBroadcastContent !== 'none') continue;
      if (lang && !/^es/i.test(lang)) continue;
      out[x.id] = {min:isoMin(cd.duration), title:sn.title || ''};
    }
  }
  return out;
}
const MOV_JUNK = /trailer|resumen|reaccion|avance|promo|escenas?\b|momentos|shorts|clip|parte \d|capitulo|episodio|explicad|recap|analisis|top \d|mejores peliculas|\d+ peliculas|novela|serie\b/;
const MOV_WORDS = /\b(peliculas?|completas?|full|movie|en espanol|espanol|latino|castellano|hd|4k|1080p|720p|estreno|gratis|nueva|oficial|cine|colombian[oa]s?|mexican[oa]s?|accion|comedia|drama|terror|suspenso|romantica|cristiana|basada en hechos reales|hechos reales)\b/g;
function movieQueryOf(title){
  const segs = String(title).replace(/\(.*?\)|\[.*?\]|【.*?】/g, ' ').split(/\s[|\-–—•:]\s|[|•]/);
  const cleaned = segs.map(x => norm(x).replace(MOV_WORDS, ' ').replace(/\b(19|20)\d\d\b/g, ' ').replace(/\s+/g, ' ').trim()).filter(x => x.length >= 2);
  return cleaned.sort((a, b) => b.length - a.length)[0] || '';
}
async function matchMovie(v){
  const q = movieQueryOf(v.title); if (!q || q.split(' ').length > 7) return null;
  const ym = norm(v.title).match(/\b(19[3-9]\d|20[0-4]\d)\b/), y = ym ? +ym[1] : 0;
  let r; try { r = await tmdb('/search/movie', {query:q, include_adult:'false'}); } catch { return null; }
  const t = norm(v.title);
  for (const m of (r.results || []).slice(0, 5)) {
    if (!m.poster_path || !m.overview || m.adult) continue;
    const names = [norm(m.title), norm(m.original_title)];
    const fits = names.some(n => { const w = n.split(' ').filter(x => x && !STOP.has(x)); return w.length && w.join('').length >= 3 && w.every(x => t.split(' ').includes(x)); });
    if (!fits) continue;
    if (y && m.release_date && Math.abs(+year(m.release_date) - y) > 1) continue;
    if (m.runtime && v.min < m.runtime * .6) continue;
    return m;
  }
  return null;
}
function lastRow(base){ try { const o = JSON.parse(localStorage.getItem(YTC + base + '-last')); return (o && o.v) || null; } catch { return null; } }
async function ytMovies(q){
  const base = 'yrow-' + norm(q).replace(/ /g, '_');
  const ck = base + '-' + new Date().toLocaleDateString('sv');
  const cached = ytCacheGet(ck);
  if (cached) return cached.filter(m => movieOk(m.id));
  try { return await ytMoviesFresh(q, base, ck); }
  catch (e) {
    // YouTube no respondió (o se agotaron las búsquedas de hoy): se usa lo último que sí funcionó
    const old = (lastRow(base) || []).filter(m => movieOk(m.id));
    if (old.length) return old;
    const words = norm(q).split(' ').filter(w => w && !STOP.has(w) && !/^(pelicula|completa|espanol|latino|en|de)$/.test(w));
    const pool = movPool.filter(m => movieOk(m.id)).map(normMovie);
    if (pool.length && !words.length) return pool;
    if (pool.length && !/colombiana|mexicana|comedia|suspenso/.test(norm(q))) return pool;
    throw e;
  }
}
async function ytMoviesFresh(q, base, ck){
  const r = await ytApi('search', {part:'snippet', type:'video', videoEmbeddable:'true', videoSyndicated:'true', videoDuration:'long', q, maxResults:25, regionCode:REGION, relevanceLanguage:'es', safeSearch:'moderate'});
  const cands = (r.items || []).map(i => ({id:i.id && i.id.videoId, title:(i.snippet && i.snippet.title) || ''}))
    .filter(v => v.id && !MOV_JUNK.test(norm(v.title)) && !BAD_LANG.test(norm(v.title)));
  const info = cands.length ? await playableInfo(cands.map(v => v.id)) : {};
  const ok = cands.filter(v => info[v.id] && info[v.id].min >= 60).map(v => ({...v, min:info[v.id].min}));
  const found = new Map();
  for (let i = 0; i < ok.length; i += 8) {
    const ms = await Promise.all(ok.slice(i, i + 8).map(v => matchMovie(v).then(m => m && {v, m})));
    for (const x of ms) if (x) {
      const f = found.get(x.m.id);
      if (f) f.alts.push({id:x.v.id, title:x.v.title}); else found.set(x.m.id, {m:x.m, id:x.v.id, title:x.v.title, alts:[]});
    }
  }
  const res = [];
  for (const f of found.values()) {
    if (!movieOk(f.m.id)) ytCacheSet('mov-' + f.m.id, {id:f.id, title:f.title, alts:f.alts});
    res.push(normMovie(f.m));
  }
  poolAdd(res);
  ytCacheSet(ck, res);
  if (res.length) ytCacheSet(base + '-last', res);
  return res;
}

$('#v-serie').addEventListener('click', e => {
  if (e.target.id === 'ovMore' || e.target.id === 'dOverview') { $('#dOverview').classList.remove('clamp'); $('#ovMore')?.remove(); }
});
$('#dSeasons').addEventListener('click', e => {
  const b = e.target.closest('[data-season]'); if (!b || !serieData) return;
  for (const x of $('#dSeasons').children) x.setAttribute('aria-current', x === b);
  loadSeason(serieData.id, +b.dataset.season, serieSeq);
});
let curSeason = 1;
async function loadSeason(id, n, seq){
  curSeason = n;
  $('#dEps').innerHTML = epSkeleton();
  try {
    const s = await tmdb(`/tv/${id}/season/${n}`);
    if (seq !== serieSeq) return;
    seasonEps = (s.episodes || []).map(ep => ({n:ep.episode_number, name:ep.episode_number + '. ' + (ep.name || 'Capítulo ' + ep.episode_number)}));
    $('#dEps').innerHTML = (s.episodes || []).map(ep => `<div class="epi" role="button" tabindex="0" data-epplay="${+ep.episode_number}">
      <div class="st" style="${ep.still_path ? `background-image:url(&quot;${esc(img('w300', ep.still_path))}&quot;)` : ''}"></div>
      <div><b>${ep.episode_number}. ${esc(ep.name || 'Capítulo ' + ep.episode_number)}</b>
        <small>${ep.runtime ? ep.runtime + ' min' : ''}</small>
        <span class="ple">▶ Ver</span></div></div>`).join('') || '<div class="empty">Sin capítulos.</div>';
    if (serieData) renderSerieCta(serieData);
  } catch { if (seq === serieSeq) $('#dEps').innerHTML = '<div class="empty">No cargaron los capítulos.</div>'; }
}

/* ---------- Capítulos automáticos de YouTube ---------- */
const YKEY = 'reelflix-yt';
let YT_KEY = (() => { try { return localStorage.getItem(YKEY) || ''; } catch { return ''; } })();
const HAS_YT = () => !!(YT_KEY || SERVER);
const YTC = 'reelflix-ytc-';
const ytCacheGet = k => { try { const o = JSON.parse(localStorage.getItem(YTC + k)); if (o && Date.now() - o.at < 7 * 864e5) return o.v; } catch {} return null; };
/* La caché de YouTube nunca debe llenar el teléfono: si no hay espacio se borran las copias más viejas,
   para que Mi lista, el progreso y las monedas siempre se puedan guardar. */
function ytCachePrune(all){
  try {
    const ks = Object.keys(localStorage).filter(k => k.startsWith(YTC));
    const at = k => { try { return JSON.parse(localStorage.getItem(k)).at || 0; } catch { return 0; } };
    const old = ks.map(k => [k, at(k)]).sort((a, b) => a[1] - b[1]);
    const cut = all ? Math.ceil(old.length / 2) : 0;
    old.forEach(([k, a], i) => { if (i < cut || Date.now() - a > 7 * 864e5) localStorage.removeItem(k); });
  } catch {}
}
const ytCacheSet = (k, v) => {
  const s = JSON.stringify({at:Date.now(), v});
  try { localStorage.setItem(YTC + k, s); }
  catch { ytCachePrune(true); try { localStorage.setItem(YTC + k, s); } catch {} }
};
ytCachePrune(false);
/* Pide a YouTube solo los datos que se usan: las respuestas completas (descripciones, etiquetas)
   pesan cientos de KB y hacen caer el servidor gratuito ("Failed to fetch") */
const THUMBS = 'thumbnails(maxres/url,standard/url,high/url,medium/url,default/url)';
const YT_FIELDS = {
  search: () => `nextPageToken,items(id(videoId,playlistId),snippet(title,channelTitle,channelId,${THUMBS}))`,
  videos: parts => 'items(' + ['id',
    parts.includes('snippet') && 'snippet(title,defaultAudioLanguage,liveBroadcastContent)',
    parts.includes('contentDetails') && 'contentDetails(duration,regionRestriction,contentRating/ytRating)',
    parts.includes('status') && 'status(embeddable,privacyStatus)',
    parts.includes('player') && 'player(embedWidth,embedHeight)'].filter(Boolean).join(',') + ')',
  playlistItems: parts => 'nextPageToken,items(' + [
    parts.includes('snippet') && `snippet(title,position,resourceId/videoId,${THUMBS})`,
    parts.includes('contentDetails') && 'contentDetails/videoId'].filter(Boolean).join(',') + ')',
};
let ytNoFields = false;
/* El servidor usa la dirección como clave de su caché, y Cloudflare no acepta claves de más de 512 bytes
   (si se pasa, el servidor se cae: "Failed to fetch"). Se mantiene cada petición bien por debajo. */
const KEY_MAX = 480;
function ytKeyLen(path, params){
  const ps = new URLSearchParams(Object.entries(params).filter(([, v]) => v != null).map(([k, v]) => [k, String(v)]));
  ps.sort();
  return new TextEncoder().encode('yt:/yt/' + path + '?' + ps).length;
}
async function ytApi(path, params){
  let auto = false;
  if (YT_FIELDS[path] && !params.fields && !ytNoFields) { params = {...params, fields:YT_FIELDS[path](String(params.part || '').split(','))}; auto = true; }
  if (SERVER && !YT_KEY && ytKeyLen(path, params) > KEY_MAX) {
    if (auto) { const {fields, ...rest} = params; params = rest; auto = false; }   // 1) sin el filtro de campos
    const ids = String(params.id || '').split(',').filter(Boolean);
    if (ytKeyLen(path, params) > KEY_MAX && ids.length > 1) {                       // 2) por partes, y se unen los resultados
      const half = Math.ceil(ids.length / 2);
      const [a, b] = await Promise.all([ytApi(path, {...params, id:ids.slice(0, half).join(',')}), ytApi(path, {...params, id:ids.slice(half).join(',')})]);
      return {...a, items:[...(a.items || []), ...(b.items || [])]};
    }
  }
  try { return await ytRaw(path, params); }
  catch (e) {
    if (!auto || e.status !== 400) throw e;
    ytNoFields = true;   // si YouTube no acepta el filtro, se pide completo
    const {fields, ...rest} = params;
    return ytApi(path, rest);
  }
}
async function ytRaw(path, params){
  if (!HAS_YT()) { const e = new Error('sin clave'); e.reason = 'nokey'; throw e; }
  const u = new URL(YT_KEY ? 'https://www.googleapis.com/youtube/v3/' + path : SERVER + '/yt/' + path);
  if (YT_KEY) u.searchParams.set('key', YT_KEY);
  for (const [k, v] of Object.entries(params)) if (v != null) u.searchParams.set(k, v);
  let r;
  try { r = await fetch(u); } catch { const e = new Error('red'); e.reason = 'network'; throw e; }
  if (!r.ok) {
    let reason = 'error';
    try { const j = await r.json(); reason = (j.error && j.error.errors && j.error.errors[0] && j.error.errors[0].reason) || (j.error && j.error.status) || reason; } catch {}
    const e = new Error(reason); e.reason = reason; e.status = r.status; throw e;
  }
  return r.json();
}
const norm = t => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9ñ]+/g, ' ').trim();
const STOP = new Set(['el','la','los','las','de','del','y','en','un','una','the','of','a']);
function scorePl(p, d){
  const t = norm(p.title), words = norm(d.name).split(' ').filter(w => w && !STOP.has(w));
  let sc = 0;
  if (words.length && words.every(w => t.includes(w))) sc += 10;
  else if (words.some(w => w.length > 3 && t.includes(w))) sc += 3;
  if (/capitulo|capitulos|completa|episodio|temporada|novela|serie|espanol|latino/.test(t)) sc += 2;
  if (/\b(episode|episodes|full|season|english|eng|sub|subbed|subtitles|dubbed|part)\b/.test(t)) sc -= 6;
  if (/trailer|resumen|reaccion|momentos|escena|shorts|cancion|soundtrack|ost|karaoke|parodia|cover|musica/.test(t)) sc -= 8;
  const n = d.number_of_episodes || 0;
  if (n && p.count) sc += Math.max(0, 5 - Math.abs(p.count - n) / Math.max(1, n) * 5);
  if (/portugues|dublado|ingles|english|turkish|turco|korean|coreano|subtitulad|sub espanol|subs\b/.test(t)) sc -= 30;
  if (p.count < 2) sc -= 20;
  return sc;
}
/* Revisa el idioma del audio de los primeros videos de la lista (cuando YouTube lo informa) */
async function audioSpanish(plId){
  try {
    const r = await ytApi('playlistItems', {part:'contentDetails', playlistId:plId, maxResults:5});
    const ids = (r.items || []).map(i => i.contentDetails && i.contentDetails.videoId).filter(Boolean);
    if (!ids.length) return false;
    const v = await ytApi('videos', {part:'snippet', id:ids.join(',')});
    const langs = (v.items || []).map(x => (x.snippet && x.snippet.defaultAudioLanguage) || '').filter(Boolean);
    if (!langs.length) return true; // YouTube no lo informa: se confía en el título y en el idioma de la serie
    return langs.filter(l => /^es/i.test(l)).length * 2 >= langs.length;
  } catch (e) { if (/quota|keyInvalid/i.test(e.reason || '')) throw e; return true; }
}
async function findPlaylists(d){
  const r = await ytApi('search', {part:'snippet', type:'playlist', q:d.name + ' capítulos completos', maxResults:10, regionCode:REGION, relevanceLanguage:'es', safeSearch:'moderate'});
  const ids = (r.items || []).map(i => i.id && i.id.playlistId).filter(Boolean);
  if (!ids.length) return [];
  const det = await ytApi('playlists', {part:'snippet,contentDetails', id:ids.join(','), maxResults:10});
  const cands = (det.items || []).map(p => ({
    id:p.id, title:p.snippet.title, channel:p.snippet.channelTitle, count:(p.contentDetails && p.contentDetails.itemCount) || 0,
    thumb:(p.snippet.thumbnails && (p.snippet.thumbnails.medium || p.snippet.thumbnails.default || {}).url) || ''
  })).map(p => ({...p, score:scorePl(p, d)})).filter(p => p.count >= 2 && p.score > -10).sort((a, b) => b.score - a.score);
  const ok = [];
  for (const p of cands.slice(0, 6)) { if (ok.length >= 4) break; if (await audioSpanish(p.id)) ok.push(p); }
  return ok;
}
async function loadPlItems(plId){
  const cached = ytCacheGet('pl-' + plId); if (cached) return cached;
  const out = []; let token = '';
  for (let page = 0; page < 4; page++) {
    const r = await ytApi('playlistItems', {part:'snippet', playlistId:plId, maxResults:50, ...(token ? {pageToken:token} : {})});
    for (const it of r.items || []) {
      const sn = it.snippet || {};
      if (/^(Deleted|Private) video$/i.test(sn.title || '')) continue;
      out.push({pos:typeof sn.position === 'number' ? sn.position : out.length, title:sn.title, thumb:(sn.thumbnails && (sn.thumbnails.medium || sn.thumbnails.default || {}).url) || ''});
    }
    token = r.nextPageToken; if (!token) break;
  }
  ytCacheSet('pl-' + plId, out);
  return out;
}
function ytKeyCard(bad){
  return `<div class="keybox" style="margin:0">
    <h2>${bad ? 'La clave de YouTube no funciona' : 'Activa los capítulos automáticos'}</h2>
    <p>${bad ? 'Revisa que esté bien copiada (empieza por AIza) y que la “YouTube Data API v3” esté habilitada en tu proyecto de Google.' : 'Pega una sola vez tu clave de YouTube y REELFLIX buscará los capítulos de cada serie para verlos aquí. Se guarda solo en este teléfono.'}</p>
    <form class="link ykform">
      <input class="ykin" placeholder="Clave de YouTube (empieza por AIza…)" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Clave de YouTube">
      <button class="btn p" type="submit">Activar</button>
    </form>
    <p class="msg ykmsg" role="status"></p></div>`;
}
function bindYtKey(box, after){
  box.querySelector('.ykform').onsubmit = e => {
    e.preventDefault();
    const v = box.querySelector('.ykin').value.trim();
    if (!/^AIza[0-9A-Za-z_-]{30,}$/.test(v)) { box.querySelector('.ykmsg').textContent = 'Esa clave no tiene el formato correcto: empieza por AIza y no lleva espacios.'; return; }
    YT_KEY = v; try { localStorage.setItem(YKEY, v); } catch {}
    after();
  };
}
let ytState = null; // {d, pls, sel, items}
async function renderYt(d, opts = {}){
  const box = $('#ytBox'), seq = serieSeq;
  if (!HAS_YT() || opts.bad) {
    box.innerHTML = ytKeyCard(opts.bad);
    bindYtKey(box, () => renderYt(d, {search:true}));
    return;
  }
  let pls = ytCacheGet('s2-' + d.id);
  if (isDub(d) && !(pls && pls.length)) { box.innerHTML = ''; return; }
  if (!pls && !opts.search) {
    box.innerHTML = `<button class="btn w" id="ytGo" type="button"><svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M7 4v16l13-8z"/></svg> Buscar lista de capítulos</button>`;
    $('#ytGo').onclick = () => renderYt(d, {search:true});
    return;
  }
  if (!pls) {
    box.innerHTML = '<div class="empty">Buscando…</div>';
    try { pls = await findPlaylists(d); ytCacheSet('s2-' + d.id, pls); }
    catch (e) { if (seq === serieSeq) ytError(d, e); return; }
    if (seq !== serieSeq) return;
  }
  if (!pls.length) {
    box.innerHTML = `<div class="empty">No hay lista de “${esc(d.name)}” en YouTube.</div>
      <div class="acts"><button class="btn b sm" id="ytAgain" type="button">Buscar de nuevo</button></div>`;
    $('#ytAgain').onclick = () => { try { localStorage.removeItem(YTC + 's2-' + d.id); } catch {} renderYt(d, {search:true}); };
    return;
  }
  const it = byTmdb(d.id);
  const linked = it && it.url && embed(it.url);
  let sel = opts.sel || (linked && linked.list && pls.some(p => p.id === linked.list) ? linked.list : pls[0].id);
  ytState = {d, pls, sel, items:null};
  drawYt();
  try { ytState.items = await loadPlItems(sel); }
  catch (e) { if (seq === serieSeq) ytError(d, e); return; }
  if (seq !== serieSeq || !ytState || ytState.sel !== sel) return;
  drawYt();
}
function drawYt(){
  const {d, pls, sel, items} = ytState;
  const p = pls.find(x => x.id === sel) || pls[0];
  const it = byTmdb(d.id);
  const linked = it && it.url && embed(it.url);
  const curEp = linked && linked.list === sel ? (it.ep || 0) : -1;
  $('#ytBox').innerHTML = `<div class="ytpl">
      <div class="th" style="${p.thumb ? `background-image:url(&quot;${esc(p.thumb)}&quot;)` : ''}"></div>
      <div><b>${esc(p.title)}</b><small>${esc(p.channel)} · ${p.count} videos</small>
        <div class="acts"><button class="btn w sm" data-ytep="${curEp >= 0 ? curEp : (items && items[0] ? items[0].pos : 0)}">▶ ${curEp > 0 ? 'Seguir en el capítulo ' + (curEp + 1) : 'Ver desde el capítulo 1'}</button></div></div>
    </div>
    ${items ? (items.length ? `<div class="yteps">${items.map(e => `<button class="ytep${e.pos === curEp ? ' on' : ''}" data-ytep="${+e.pos}">
        <div class="th" style="${e.thumb ? `background-image:url(&quot;${esc(e.thumb)}&quot;)` : ''}"></div>
        <span><b>${e.pos + 1}.</b> ${esc(e.title)}</span></button>`).join('')}</div>` : '<div class="empty">Esta lista no tiene videos disponibles.</div>')
      : '<div class="empty">Cargando capítulos…</div>'}
    ${pls.length > 1 ? `<p class="small">Otras listas:</p>
      <div class="alt">${pls.map(x => `<button data-ypl="${esc(x.id)}" aria-current="${x.id === sel}" title="${esc(x.title)}">${esc(x.title)} · ${x.count}</button>`).join('')}</div>` : ''}`;
}
$('#ytBox').addEventListener('click', e => {
  if (!ytState) return;
  const ep = e.target.closest('[data-ytep]');
  if (ep) { playYtEp(+ep.dataset.ytep); return; }
  const pl = e.target.closest('[data-ypl]');
  if (pl && pl.dataset.ypl !== ytState.sel) renderYt(ytState.d, {sel:pl.dataset.ypl});
});
function playYtEp(i){
  const {d, sel, items} = ytState;
  let it = byTmdb(d.id);
  if (!it) { toggleList(d); it = byTmdb(d.id); }
  const url = 'https://www.youtube.com/playlist?list=' + sel;
  if (it.url !== url || it.ep !== i) { it.url = url; it.ep = i; it.time = 0; it.dur = 0; }
  const found = items && items.find(x => x.pos === i);
  it.epTitle = found ? found.title : it.epTitle;
  save();
  play(it.id);
}
const ytBadKey = e => { const r = e && e.reason; return r === 'keyInvalid' || r === 'badRequest' || r === 'API_KEY_INVALID' || r === 'accessNotConfigured'; };
function ytErrMsg(e){
  const r = e && e.reason;
  if (ytBadKey(e)) return 'La clave de YouTube no funciona.';
  return /quota|rateLimit|dailyLimit/i.test(r || '') ? 'YouTube agotó las búsquedas de hoy. Vuelve mañana.'
    : r === 'network' ? 'Sin conexión.' : 'YouTube no respondió. Intenta de nuevo.';
}
function ytError(d, e){
  const r = e && e.reason;
  if (r === 'keyInvalid' || r === 'badRequest' || r === 'API_KEY_INVALID' || r === 'accessNotConfigured' || r === 'forbidden' && e.status === 403 && !/quota/i.test(r)) { renderYt(d, {bad:true}); return; }
  const msg = /quota|rateLimit|dailyLimit/i.test(r || '')
    ? 'YouTube agotó las búsquedas de hoy. Vuelve mañana.'
    : r === 'network' ? 'Sin conexión.' : 'YouTube no respondió. Intenta de nuevo.';
  $('#ytBox').innerHTML = `<div class="empty">${msg}</div><div class="acts"><button class="btn b sm" id="ytRetry" type="button">Reintentar</button></div>`;
  $('#ytRetry').onclick = () => renderYt(d, {search:true});
}
$('#ytKeyChange').addEventListener('click', () => {
  try { localStorage.removeItem(YKEY); } catch {}
  YT_KEY = '';
  $('#msg').textContent = 'Listo. Pega tu nueva clave en una serie.';
  $('#msg').scrollIntoView({block:'center'});
});

/* ---------- Ver un capítulo concreto ---------- */
const BAD_LANG = /portugues|dublado|ingles|english|turkish|turco|korean|coreano|subtitulad|sub espanol|subs\b/;
const epRe = n => new RegExp('\\b(capitulo|cap|episodio|ep|parte)\\s*0*' + n + '\\b');
function epMatch(title, season, n){
  const t = norm(title);
  if (!epRe(n).test(t)) return false;
  const tm = t.match(/temporada\s*(\d+)/);
  return season > 1 ? !!(tm && +tm[1] === season) : !(tm && +tm[1] > 1);
}
/* ---------- Series dobladas: canales oficiales (oficiales.js) ---------- */
const OFICIALES = (window.REELFLIX_OFICIALES || []).filter(c => c && (c.id || c.n));
const isDub = d => !!d && !!d.original_language && d.original_language !== 'es';
const OF_JUNK = /trailer|avance|promo|reaccion|resumen|shorts|clip|escena|opening|ending|amv|teaser/;
async function officialChannels(){
  const out = [];
  for (const c of OFICIALES) {
    if (c.id) { out.push({id:c.id, n:c.n || ''}); continue; }
    const ck = 'ofc-' + norm(c.n).replace(/ /g, '_');
    let v = ytCacheGet(ck);
    if (!v) {
      const r = await ytApi('search', {part:'snippet', type:'channel', q:c.n, maxResults:5});
      const hit = (r.items || []).find(i => i.snippet && norm(i.snippet.title) === norm(c.n));   // solo el nombre exacto
      v = hit ? {id:hit.snippet.channelId} : {none:true};
      ytCacheSet(ck, v);
    }
    if (v.id) out.push({id:v.id, n:c.n});
  }
  return out;
}
const ofInflight = {};
function findOfficial(d){
  const ck = 'of-' + d.id;
  const c = ytCacheGet(ck); if (c) return Promise.resolve(c);
  return ofInflight[d.id] ||= (async () => {
    try {
      const names = [...new Set([d.name, d.original_name].filter(Boolean))];
      const fits = t => names.some(nm => { const w = norm(nm).split(' ').filter(x => x && !STOP.has(x)); return w.length && w.every(x => norm(t).includes(x)); });
      const vids = [], pls = [];
      for (const ch of await officialChannels()) {
        const r = await ytApi('search', {part:'snippet', type:'video,playlist', channelId:ch.id, q:d.name, maxResults:25, safeSearch:'moderate'});
        for (const i of r.items || []) {
          const sn = i.snippet || {}, t = sn.title || '';
          if (!fits(t) || OF_JUNK.test(norm(t)) || BAD_LANG.test(norm(t))) continue;
          const thumb = (sn.thumbnails && (sn.thumbnails.high || sn.thumbnails.medium || {}).url) || '';
          if (i.id && i.id.videoId) vids.push({id:i.id.videoId, title:t, ch:sn.channelTitle || ch.n, thumb});
          else if (i.id && i.id.playlistId) pls.push({id:i.id.playlistId, title:t, channel:sn.channelTitle || ch.n, thumb});
        }
      }
      const audio = vids.length ? await audioMap(vids.map(v => v.id)) : {};
      const okV = vids.filter((v, i) => vids.findIndex(x => x.id === v.id) === i && (audio[v.id] ? /^es/i.test(audio[v.id]) : SPANISH_HINT.test(norm(v.title))));
      okV.sort((a, b) => ((parseEp(a.title) || {}).n || 1e4) - ((parseEp(b.title) || {}).n || 1e4));
      let okP = [];
      if (pls.length) {
        const det = await ytApi('playlists', {part:'snippet,contentDetails', id:pls.map(p => p.id).join(','), maxResults:25});
        const cnt = Object.fromEntries((det.items || []).map(p => [p.id, (p.contentDetails && p.contentDetails.itemCount) || 0]));
        for (const p of pls) if ((cnt[p.id] || 0) >= 2 && (SPANISH_HINT.test(norm(p.title)) || await audioSpanish(p.id))) okP.push({...p, count:cnt[p.id], score:0});
      }
      const res = {vids:okV, pls:okP};
      ytCacheSet(ck, res);
      if (okP.length) ytCacheSet('s2-' + d.id, okP);
      return res;
    } finally { delete ofInflight[d.id]; }
  })();
}
async function renderOfficial(d, run){
  const box = $('#dOf'), seq = serieSeq;
  $('#dOfWrap').hidden = false;
  let of = ytCacheGet('of-' + d.id);
  if (!of && !run) {
    box.innerHTML = `<p class="small">Solo se ven capítulos publicados por canales oficiales.</p>
      <button class="btn w sm" type="button" id="ofGo">▶ Buscar capítulos oficiales en español</button>`;
    $('#ofGo').onclick = () => renderOfficial(d, true);
    return;
  }
  if (!of) {
    if (!HAS_YT()) { box.innerHTML = ytKeyCard(false); bindYtKey(box, () => renderOfficial(d, true)); return; }
    box.innerHTML = '<div class="empty">Buscando en canales oficiales…</div>';
    try { of = await findOfficial(d); }
    catch (e) { if (seq === serieSeq) box.innerHTML = `<div class="empty">${ytErrMsg(e)}</div>`; return; }
    if (seq !== serieSeq) return;
  }
  if (of.pls.length) { $('#dYtWrap h2').textContent = 'Listas oficiales'; $('#dYtWrap').hidden = false; renderYt(d); }
  box.innerHTML = of.vids.length
    ? `<div class="yteps">${of.vids.map((x, i) => `<button class="ytep" type="button" data-ofv="${i}">
        <div class="th" style="${x.thumb ? `background-image:url(&quot;${esc(x.thumb)}&quot;)` : ''}"></div>
        <span>${esc(x.title)}<br><small>${esc(x.ch)}</small></span></button>`).join('')}</div>`
    : (of.pls.length ? '<p class="small">Mira las listas oficiales de abajo.</p>'
      : (() => {
        const where = [...document.querySelectorAll('#dProv span')].map(x => x.textContent);
        return `<div class="empty">${where.length ? `Los capítulos completos están en ${esc(where.join(' y '))}.` : 'No hay capítulos oficiales en español en YouTube.'}
          Aquí solo se ven los que publican canales oficiales.</div>`;
      })());
  box.querySelectorAll('[data-ofv]').forEach(b => b.onclick = () => { const x = of.vids[+b.dataset.ofv]; playTemp(d.name + ' · ' + x.title, 'https://www.youtube.com/watch?v=' + x.id); });
}
/* ---------- Fila "Anime gratis en español": listas completas de canales oficiales ---------- */
let animeItems = [];
async function animeFetch(){
  const day = 'anime-' + new Date().toLocaleDateString('sv');
  const c = ytCacheGet(day); if (c) return c;
  try {
    const out = [];
    for (const ch of await officialChannels()) {
      const r = await ytApi('search', {part:'snippet', type:'playlist', channelId:ch.id, q:'capítulos español latino castellano doblaje', maxResults:25, safeSearch:'moderate'});
      const pls = (r.items || []).filter(i => i.id && i.id.playlistId && i.snippet && !OF_JUNK.test(norm(i.snippet.title)) && !BAD_LANG.test(norm(i.snippet.title)))
        .map(i => ({id:i.id.playlistId, t:i.snippet.title, ch:i.snippet.channelTitle || ch.n,
          thumb:(i.snippet.thumbnails && (i.snippet.thumbnails.high || i.snippet.thumbnails.medium || {}).url) || ''}));
      if (!pls.length) continue;
      const det = await ytApi('playlists', {part:'contentDetails', id:pls.map(p => p.id).join(','), maxResults:25});
      const cnt = Object.fromEntries((det.items || []).map(p => [p.id, (p.contentDetails && p.contentDetails.itemCount) || 0]));
      let checks = 0;
      for (const p of pls) {
        if ((cnt[p.id] || 0) < 3) continue;
        let es = SPANISH_HINT.test(norm(p.t));
        if (!es && checks < 6) { checks++; es = await audioSpanish(p.id); }
        if (es) out.push({...p, n:cnt[p.id]});
      }
    }
    ytCacheSet(day, out);
    if (out.length) ytCacheSet('anime-last', out);
    return out;
  } catch (e) { return ytCacheGet('anime-last') || []; }   // YouTube no respondió: lo último que funcionó
}
async function drawAnimeRow(){
  const row = $('#animeRow'); if (!row) return;
  if (!HAS_YT() || !OFICIALES.length) { row.hidden = true; return; }
  $('#animeTiles').innerHTML = '<div class="tile skl" aria-hidden="true"></div>'.repeat(3);
  animeItems = await animeFetch();
  if (!animeItems.length) { row.hidden = true; return; }
  $('#animeTiles').innerHTML = animeTiles() + '<button class="tile" type="button" data-v="anime"><div class="bgc" style="background:linear-gradient(135deg,#1f6bff,#0a1d55)"></div><div class="nm">Ver todo →</div></button>';
  row.hidden = false;
}
const animeTiles = () => animeItems.map((x, i) => `<button class="tile img" type="button" data-anime="${i}">
    <div class="bgc" style="${x.thumb ? `background-image:url(&quot;${esc(x.thumb)}&quot;)` : ''}"></div>
    <div class="nm">${esc(x.t)}</div>
    <div class="ft"><span>${esc(x.ch)}</span><span>${x.n} cap.</span></div></button>`).join('');
/* ---------- Sección Anime: fichas de TMDB + lo oficial gratis ---------- */
let anPage = 0, anBusy = false;
const ANIME_P = {with_genres:16, with_original_language:'ja', sort_by:'popularity.desc', include_adult:'false'};
const animeClean = arr => (arr || []).filter(x => x && x.name && x.poster_path && x.overview);
async function loadAnime(){
  // Gratis aquí (listas oficiales; usa la misma caché diaria que la fila de Inicio)
  const fr = $('#anFree');
  if (!HAS_YT() || !OFICIALES.length) fr.innerHTML = '<div class="empty">Por ahora no hay anime oficial gratis en YouTube.</div>';
  else {
    if (!animeItems.length) { fr.innerHTML = '<div class="tile skl" aria-hidden="true"></div>'.repeat(3); animeItems = await animeFetch(); }
    fr.innerHTML = animeItems.length ? animeTiles() : '<div class="empty">Por ahora no hay anime oficial gratis en YouTube.</div>';
  }
  if (anPage) return;   // el catálogo ya está cargado
  $('#anPop').innerHTML = skeleton(12);
  try {
    const [pop, ads] = await Promise.all([
      tmdb('/discover/tv', {...ANIME_P, page:1}),
      tmdb('/discover/tv', {...ANIME_P, watch_region:REGION, with_watch_monetization_types:'free|ads', page:1}).catch(() => ({results:[]}))]);
    anPage = 1;
    const ad = animeClean(ads.results);
    $('#anAdsWrap').hidden = !ad.length;
    $('#anAds').innerHTML = ad.map(x => posterHTML(x, true)).join('');
    $('#anPop').innerHTML = animeClean(pop.results).map(x => posterHTML(x)).join('') || '<div class="empty">Nada por ahora.</div>';
    $('#anMore').hidden = !(pop.page < pop.total_pages);
  } catch (e) { apiFail(e); $('#anPop').innerHTML = '<div class="empty">Catálogo no disponible.</div>'; }
}
$('#anMore').addEventListener('click', async () => {
  if (anBusy) return; anBusy = true; $('#anMore').textContent = 'Cargando…';
  try {
    const r = await tmdb('/discover/tv', {...ANIME_P, page:anPage + 1});
    anPage = r.page;
    $('#anPop').insertAdjacentHTML('beforeend', animeClean(r.results).map(x => posterHTML(x)).join(''));
    $('#anMore').hidden = !(r.page < r.total_pages && r.page < 20);
  } catch (e) { toast('No cargó. Intenta de nuevo.'); }
  finally { anBusy = false; $('#anMore').textContent = 'Cargar más'; }
});
document.addEventListener('click', e => {
  const b = e.target.closest('[data-anime]'); if (!b) return;
  const x = animeItems[+b.dataset.anime]; if (!x) return;
  const url = 'https://www.youtube.com/playlist?list=' + x.id;
  let it = list.find(i => i.url === url);
  if (!it) { it = {id:String(uid++), t:x.t, url, thumb:x.thumb}; list.unshift(it); save(); renderLists(); }
  pendingCtx = null;
  play(it.id);
});
// Solo busca cuando el usuario baja hasta la fila (no gasta búsquedas al abrir)
(() => {
  const row = $('#animeRow'); if (!row) return;
  if (!('IntersectionObserver' in window)) { drawAnimeRow(); return; }
  const io = new IntersectionObserver(es => { if (es.some(x => x.isIntersecting)) { io.disconnect(); drawAnimeRow(); } }, {rootMargin:'300px 0px'});
  io.observe(row);
})();
/* ---------- Internet Archive: clásicos de dominio público en español ---------- */
const IA_CATS = [
  {t:'Todo', c:['feature_films', 'classic_tv', 'classic_cartoons', 'animationandcartoons']},
  {t:'Películas', c:['feature_films']},
  {t:'Dibujos', c:['classic_cartoons', 'animationandcartoons']},
  {t:'Series de TV', c:['classic_tv']},
];
const IA_LANG = 'language:(spa OR spanish OR "español" OR espanol)';
const iaMap = new Map();   // identificador → datos, para reproducir al tocar
const iaQ = s => String(s).replace(/[^\p{L}\p{N} ]+/gu, ' ').trim();
async function iaSearch(_, cat, page, text){
  const cols = IA_CATS[cat || 0].c;
  // Filtro fijo: solo colecciones curadas de dominio público y audio en español (nunca "Community Video")
  let q = `mediatype:movies AND collection:(${cols.join(' OR ')}) AND ${IA_LANG} AND -collection:opensource_movies`;
  if (text) { const t = iaQ(text); if (!t) return {items:[], more:false}; q += ` AND title:(${t})`; }
  const rows = 24;
  const ck = 'ia-' + (cat || 0) + '-' + norm(text || '').replace(/ /g, '_').slice(0, 60) + '-' + page;
  let j = ytCacheGet(ck);
  if (!j) {
    const u = new URL('https://archive.org/advancedsearch.php');
    u.searchParams.set('q', q);
    for (const f of ['identifier', 'title', 'year', 'runtime', 'downloads']) u.searchParams.append('fl[]', f);
    u.searchParams.append('sort[]', 'downloads desc');
    u.searchParams.set('rows', rows); u.searchParams.set('page', page); u.searchParams.set('output', 'json');
    const r = await fetch(u);
    if (!r.ok) throw new Error('archive ' + r.status);
    const x = await r.json();
    j = {docs:(x.response && x.response.docs) || [], total:(x.response && x.response.numFound) || 0};
    ytCacheSet(ck, j);
  }
  const items = j.docs.filter(d => d && d.identifier && d.title).map(d => ({
    id:String(d.identifier), t:String(Array.isArray(d.title) ? d.title[0] : d.title),
    year:d.year ? String(d.year).slice(0, 4) : '', min:iaMin(d.runtime)}));
  for (const it of items) iaMap.set(it.id, it);
  return {items, more:page * rows < j.total};
}
const iaMin = r => { if (!r) return 0; r = String(Array.isArray(r) ? r[0] : r);
  const m = r.match(/(\d+):(\d+)(?::(\d+))?/); if (m) return m[3] ? +m[1] * 60 + +m[2] : +m[1];
  const n = r.match(/\d+/); return n ? +n[0] : 0; };
const iaThumb = id => 'https://archive.org/services/img/' + encodeURIComponent(id);
const iaTilesHTML = items => items.map(x => `<button class="tile img" type="button" data-ia="${esc(x.id)}">
    <div class="bgc" style="background-image:url(&quot;${esc(iaThumb(x.id))}&quot;)"></div>
    <div class="nm">${esc(x.t)}</div>
    <div class="ft"><span>${esc([x.year, x.min ? x.min + ' min' : ''].filter(Boolean).join(' · '))}</span><span>▶ Ver</span></div></button>`).join('');
document.addEventListener('click', e => {
  const b = e.target.closest('[data-ia]'); if (!b) return;
  const x = iaMap.get(b.dataset.ia); if (!x) return;
  const url = 'https://archive.org/details/' + encodeURIComponent(x.id);
  let it = list.find(i => i.url === url);
  if (!it) { it = {id:String(uid++), t:x.t, url, thumb:iaThumb(x.id)}; list.unshift(it); save(); renderLists(); }
  pendingCtx = null;
  play(it.id);
});
async function drawIaRow(){
  const row = $('#iaRow');
  $('#iaTiles').innerHTML = '<div class="tile skl" aria-hidden="true"></div>'.repeat(3);
  try {
    const r = await iaSearch('', 0, 1);
    if (!r.items.length) { row.hidden = true; return; }
    $('#iaTiles').innerHTML = iaTilesHTML(r.items.slice(0, 12)) + '<button class="tile" type="button" data-v="clasicos"><div class="bgc" style="background:linear-gradient(135deg,#1f6bff,#0a1d55)"></div><div class="nm">Ver todo →</div></button>';
  } catch { row.hidden = true; }   // archive.org no respondió: la fila no aparece
}
(() => {
  const row = $('#iaRow'); if (!row) return;
  if (!('IntersectionObserver' in window)) { drawIaRow(); return; }
  const io = new IntersectionObserver(es => { if (es.some(x => x.isIntersecting)) { io.disconnect(); drawIaRow(); } }, {rootMargin:'300px 0px'});
  io.observe(row);
})();
let iaCat = 0, iaPage = 0, iaBusy = false;
async function loadClasicos(more){
  if (!more) {
    $('#iaCats').innerHTML = IA_CATS.map((c, i) => `<button type="button" data-iacat="${i}" aria-current="${i === iaCat}">${esc(c.t)}</button>`).join('');
    if (iaPage && !more) return;   // ya cargado: se conserva
    iaPage = 0; $('#iaGrid').innerHTML = skeleton(8).replace(/poster sk/g, 'tile skl');
  }
  if (iaBusy) return; iaBusy = true;
  const cat = iaCat;
  try {
    const r = await iaSearch('', cat, iaPage + 1);
    if (cat !== iaCat) return;
    iaPage++;
    if (iaPage === 1) $('#iaGrid').innerHTML = '';
    $('#iaGrid').insertAdjacentHTML('beforeend', iaTilesHTML(r.items));
    if (!$('#iaGrid').children.length) $('#iaGrid').innerHTML = '<div class="empty">Nada por ahora en esta categoría.</div>';
    $('#iaMore').hidden = !r.more;
  } catch { $('#iaGrid').innerHTML = '<div class="empty">Internet Archive no respondió. Intenta más tarde.</div>'; $('#iaMore').hidden = true; }
  finally { iaBusy = false; }
}
$('#iaCats').addEventListener('click', e => {
  const b = e.target.closest('[data-iacat]'); if (!b) return;
  iaCat = +b.dataset.iacat; iaPage = 0; loadClasicos();
});
$('#iaMore').addEventListener('click', () => loadClasicos(true));
async function findEpisode(d, season, n){
  const ck = `ep-${d.id}-${season}-${n}`;
  const c = ytCacheGet(ck); if (c) return c.none ? null : c;
  // 1) En la lista de capítulos ya encontrada (no gasta búsquedas)
  const pls = ytCacheGet('s2-' + d.id) || [];
  for (const pl of pls) {
    const items = (ytState && ytState.d && ytState.d.id === d.id && ytState.sel === pl.id && ytState.items) || ytCacheGet('pl-' + pl.id);
    const hit = items && items.find(x => epMatch(x.title, season, n));
    if (hit) { const res = {kind:'pl', pl:pl.id, pos:hit.pos, title:hit.title}; ytCacheSet(ck, res); return res; }
  }
  // 2) Series dobladas: solo lo publicado por canales oficiales, nunca una búsqueda abierta
  if (isDub(d)) {
    const of = await findOfficial(d);
    const hit = of.vids.find(v => epMatch(v.title, season, n)) || (of.vids.length === 1 && n === 1 ? of.vids[0] : null);
    return hit ? {kind:'video', id:hit.id, title:hit.title, alts:[]} : null;
  }
  // 3) Búsqueda del capítulo en YouTube
  const q = d.name + (season > 1 ? ` temporada ${season}` : '') + ` capitulo ${n}`;
  const r = await ytApi('search', {part:'snippet', type:'video', videoEmbeddable:'true', q, maxResults:8, regionCode:REGION, relevanceLanguage:'es', safeSearch:'moderate'});
  const words = norm(d.name).split(' ').filter(w => w && !STOP.has(w));
  const cands = (r.items || []).map(i => ({id:i.id && i.id.videoId, title:(i.snippet && i.snippet.title) || ''})).filter(v => v.id).map(v => {
    const t = norm(v.title); let sc = 0;
    if (words.length && words.every(w => t.includes(w))) sc += 10;
    if (epMatch(v.title, season, n)) sc += 10;
    if (/trailer|resumen|reaccion|avance|promo|escena|momentos|shorts/.test(t)) sc -= 15;
    if (BAD_LANG.test(t)) sc -= 30;
    return {...v, score:sc};
  }).filter(v => v.score >= 20).sort((a, b) => b.score - a.score);
  let res = null;
  if (cands.length) {
    const v = await ytApi('videos', {part:'snippet', id:cands.slice(0, 5).map(x => x.id).join(',')});
    const audio = Object.fromEntries((v.items || []).map(x => [x.id, (x.snippet && x.snippet.defaultAudioLanguage) || '']));
    const good = cands.slice(0, 5).filter(x => !audio[x.id] || /^es/i.test(audio[x.id]));
    if (good.length) res = {kind:'video', id:good[0].id, title:good[0].title, alts:good.slice(1).map(x => ({id:x.id, title:x.title}))};
  }
  ytCacheSet(ck, res || {none:true});
  return res;
}
/* Busca el capítulo n en YouTube y lo deja listo en la serie guardada */
async function prepEpisode(d, season, n){
  const m = await findEpisode(d, season, n);
  if (!m) return null;
  let it = byTmdb(d.id);
  if (!it) { toggleList(d); it = byTmdb(d.id); }
  const label = (season > 1 ? `Temporada ${season} · ` : '') + `Capítulo ${n}`;
  if (m.kind === 'pl') {
    const url = 'https://www.youtube.com/playlist?list=' + m.pl;
    if (it.url !== url || it.ep !== m.pos) { it.url = url; it.ep = m.pos; it.time = 0; it.dur = 0; }
    it.epTitle = m.title;
  } else {
    const url = 'https://www.youtube.com/watch?v=' + m.id;
    if (it.url !== url) { it.url = url; it.ep = undefined; it.time = 0; it.dur = 0; }
    it.epTitle = label + ' · ' + m.title;
    it.label = label;
    it.alts = (m.alts || []).slice();   // otras copias por si el dueño bloquea esta
  }
  it.sn = season; it.n = n;
  save();
  return it;
}
/* Ver un capítulo: lo busca y lo abre; si no aparece, muestra las opciones de YouTube */
let busyEp = false;
function showYtPlanB(d){ $('#dYtWrap').hidden = false; renderYt(d); setTimeout(() => $('#dYtWrap').scrollIntoView({behavior:'smooth', block:'start'}), 50); }
async function playEpisode(d, season, n, el){
  if (busyEp) return;
  if (!HAS_YT()) { showYtPlanB(d); return; }
  busyEp = true;
  const lab = (el && el.querySelector('.ple')) || el, old = lab && lab.innerHTML;
  if (lab) lab.textContent = 'Buscando…';
  try {
    const it = await prepEpisode(d, season, n);
    if (!it && isDub(d)) { toast(`El capítulo ${n} no está en canales oficiales.`); renderOfficial(d); $('#dOfWrap').scrollIntoView({behavior:'smooth', block:'start'}); return; }
    if (!it) { toast(`No se encontró el capítulo ${n}.`); showYtPlanB(d); return; }
    pendingCtx = {d, season, n, eps:season === curSeason && seasonEps.length ? seasonEps : [{n, name:'Capítulo ' + n}]};
    play(it.id);
  } catch (err) { toast(ytErrMsg(err)); }
  finally { busyEp = false; if (lab) lab.innerHTML = old; }
}
$('#dEps').addEventListener('click', e => {
  const row = e.target.closest('[data-epplay]'); if (!row || !serieData) return;
  playEpisode(serieData, curSeason, +row.dataset.epplay, row);
});
$('#dEps').addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-epplay]')) { e.preventDefault(); e.target.click(); } });

/* ---------- Videos de YouTube en el buscador ---------- */
function ytSearchBlock(q){
  const box = $('#ytSearch');
  box.innerHTML = `<button class="btn b sm" type="button" id="ytSBtn" style="margin-top:14px">▶ Buscar en YouTube</button><div id="ytSRes"></div>`;
  $('#ytSBtn').onclick = () => ytSearch(q);
}
async function ytSearch(q){
  const out = $('#ytSRes');
  if (!HAS_YT()) { out.innerHTML = ytKeyCard(false); bindYtKey(out, () => ytSearch(q)); return; }
  out.innerHTML = '<div class="empty">Buscando…</div>';
  try {
    const r = await ytApi('search', {part:'snippet', type:'video,playlist', q, maxResults:12, regionCode:REGION, relevanceLanguage:'es', safeSearch:'moderate'});
    const items = (r.items || []).map(i => ({vid:i.id && i.id.videoId, pl:i.id && i.id.playlistId, title:(i.snippet && i.snippet.title) || '', ch:(i.snippet && i.snippet.channelTitle) || '',
      thumb:(i.snippet && i.snippet.thumbnails && (i.snippet.thumbnails.medium || i.snippet.thumbnails.default || {}).url) || ''}))
      .filter(x => (x.vid || x.pl) && !BAD_LANG.test(norm(x.title)));
    out.innerHTML = items.length ? `<div class="yteps">${items.map(x => `<button class="ytep" type="button" data-yurl="${esc(x.vid ? 'https://www.youtube.com/watch?v=' + x.vid : 'https://www.youtube.com/playlist?list=' + x.pl)}" data-ytitle="${esc(x.title)}">
        <div class="th" style="${x.thumb ? `background-image:url(&quot;${esc(x.thumb)}&quot;)` : ''}"></div>
        <span><b>${x.pl ? 'Lista' : 'Video'}</b> ${esc(x.title)}<br><small>${esc(x.ch)}</small></span></button>`).join('')}</div>`
      : '<div class="empty">Sin videos en español.</div>';
  } catch (e) {
    if (ytBadKey(e)) { out.innerHTML = ytKeyCard(true); bindYtKey(out, () => ytSearch(q)); }
    else out.innerHTML = `<div class="empty">${ytErrMsg(e)}</div>`;
  }
}
$('#ytSearch').addEventListener('click', e => {
  const b = e.target.closest('[data-yurl]'); if (!b) return;
  playTemp(b.dataset.ytitle, b.dataset.yurl);
});
function playTemp(t, url){
  if (playing) stopPlayer();
  epCtx = null;
  current = {id:'tmp', t, url};
  if (location.hash === '#ver') show('ver'); else location.hash = 'ver';
}

/* ---------- Minidramas (formato vertical, agrupados por serie) ---------- */
const MINI_SETS = [
  {s:'minidrama en español capitulo'},
  {s:'drama corto doblado al español capitulo'},
  {s:'reelshort en español capitulo'},
  {s:'dramabox en español capitulo'},
  {s:'mini serie vertical en español capitulo'},
];
const SPANISH_HINT = /espanol|doblad|latino|castellano/;
const MPKEY = 'reelflix-minip';
let miniSet = (() => { try { return +localStorage.getItem('reelflix-miniset') || 0; } catch { return 0; } })() % MINI_SETS.length;
let miniSeries = [], miniLoose = [], miniLong = [], feedItems = [], feedSeries = null, feedIdx = 0;
const miniProg = (() => { try { return JSON.parse(localStorage.getItem(MPKEY)) || {}; } catch { return {}; } })();
const saveProg = () => { try { localStorage.setItem(MPKEY, JSON.stringify(miniProg)); } catch {} };

/* Lee del título el nombre de la serie y el número de capítulo */
const EP_MARK = /\b(?:cap[ií]tulo|cap\.?|episodio|ep\.?|parte)\s*#?\s*0*(\d{1,4})\b/i;
function parseEp(title){
  const clean0 = String(title).replace(/#[\p{L}\d_]+/gu, ' ').replace(/[\u{1F000}-\u{1FAFF}☀-➿]/gu, ' ');
  const m = clean0.match(EP_MARK);
  if (!m) return null;
  let name = clean0.slice(0, m.index);
  if (norm(name).length < 3) name = clean0.slice(m.index + m[0].length);
  name = name.split(/\s[|｜–—]\s|\s-\s|\|/).find(x => norm(x).length >= 3) || '';
  name = name.replace(/\((?:[^)]*(?:doblad|espa[ñn]ol|latino)[^)]*)\)/ig, ' ')
    .replace(/\b(?:doblad[oa]s?\s+al\s+espa[ñn]ol|en\s+espa[ñn]ol|espa[ñn]ol\s+latino|doblaje\s+latino|completo|completa|serie|minidrama|drama\s+corto)\b/ig, ' ')
    .replace(/[\s:·•,.\-–—|]+$/g, '').replace(/^[\s:·•,.\-–—|]+/g, '').replace(/\s+/g, ' ').trim();
  if (norm(name).length < 3) return null;
  return {n:+m[1], name};
}
const keyOf = name => norm(name).split(' ').filter(w => w && !STOP.has(w)).join(' ');
function sameSeries(title, name){
  const words = keyOf(name).split(' ').filter(w => w.length > 2);
  const t = norm(title);
  return words.length ? words.filter(w => t.includes(w)).length >= Math.ceil(words.length * .8) : false;
}

async function miniSearch(q, duration, max = 25){
  const r = await ytApi('search', {part:'snippet', type:'video', videoEmbeddable:'true', videoDuration:duration, q, maxResults:max, regionCode:REGION, relevanceLanguage:'es', safeSearch:'moderate'});
  return (r.items || []).map(i => ({id:i.id && i.id.videoId, title:(i.snippet && i.snippet.title) || '', ch:(i.snippet && i.snippet.channelTitle) || '', chId:(i.snippet && i.snippet.channelId) || '',
    thumb:(i.snippet && i.snippet.thumbnails && (i.snippet.thumbnails.high || i.snippet.thumbnails.medium || {}).url) || ''})).filter(x => x.id);
}
/* Idioma del audio y si el video es vertical (alto mayor que ancho) */
const vinfo = {};
async function audioMap(ids){
  const audio = {};
  for (let i = 0; i < ids.length; i += 10) {
    const v = await ytApi('videos', {part:'snippet,player,status', maxHeight:640, id:ids.slice(i, i + 10).join(',')});
    for (const x of v.items || []) {
      const pl = x.player || {}, w = +pl.embedWidth || 0, h = +pl.embedHeight || 0;
      vinfo[x.id] = {vert:w && h ? h > w : null, ok:!(x.status && x.status.embeddable === false)};
      audio[x.id] = (x.snippet && x.snippet.defaultAudioLanguage) || '';
    }
  }
  return audio;
}
const isVertical = id => !vinfo[id] || (vinfo[id].ok && vinfo[id].vert !== false);
async function keepSpanish(arr){
  arr = arr.filter((x, i) => arr.findIndex(y => y.id === x.id) === i && !BAD_LANG.test(norm(x.title)));
  const audio = await audioMap(arr.map(x => x.id));
  return arr.filter(x => isVertical(x.id) && (audio[x.id] ? /^es/i.test(audio[x.id]) : SPANISH_HINT.test(norm(x.title))));
}
function groupSeries(arr){
  const groups = new Map(), loose = [];
  for (const x of arr) {
    const p = parseEp(x.title);
    if (!p) { loose.push(x); continue; }
    const k = x.chId + '|' + keyOf(p.name);
    if (!groups.has(k)) groups.set(k, {key:k, name:p.name, ch:x.ch, chId:x.chId, eps:[]});
    const g = groups.get(k);
    if (!g.eps.some(e => e.n === p.n)) g.eps.push({...x, n:p.n});
  }
  const out = [...groups.values()];
  for (const g of out) { g.eps.sort((a, b) => a.n - b.n); g.thumb = g.eps[0].thumb; }
  out.sort((a, b) => b.eps.length - a.eps.length);
  return {series:out, loose};
}

/* Trae todos los capítulos de una serie desde su canal y los ordena */
async function loadSeriesEps(g){
  const ck = 'mser-' + g.key;
  const c = ytCacheGet(ck); if (c && c.length) return c;
  let raw = [];
  const pr = await ytApi('search', {part:'snippet', type:'playlist', channelId:g.chId, q:g.name, maxResults:5});
  const pl = (pr.items || []).find(i => i.id && i.id.playlistId && sameSeries(i.snippet.title, g.name));
  if (pl) {
    let token = '';
    for (let page = 0; page < 6; page++) {
      const r = await ytApi('playlistItems', {part:'snippet', playlistId:pl.id.playlistId, maxResults:50, ...(token ? {pageToken:token} : {})});
      for (const it of r.items || []) {
        const sn = it.snippet || {};
        const id = sn.resourceId && sn.resourceId.videoId;
        if (id && !/^(Deleted|Private) video$/i.test(sn.title || '')) raw.push({id, title:sn.title, ch:g.ch, chId:g.chId, thumb:(sn.thumbnails && (sn.thumbnails.maxres || sn.thumbnails.standard || sn.thumbnails.high || sn.thumbnails.medium || {}).url) || ''});
      }
      token = r.nextPageToken; if (!token) break;
    }
  }
  if (raw.length < g.eps.length + 1) {
    const vr = await ytApi('search', {part:'snippet', type:'video', channelId:g.chId, q:g.name, maxResults:50, order:'date'});
    for (const i of vr.items || []) if (i.id && i.id.videoId) raw.push({id:i.id.videoId, title:i.snippet.title, ch:g.ch, chId:g.chId, thumb:(i.snippet.thumbnails && (i.snippet.thumbnails.high || i.snippet.thumbnails.medium || {}).url) || ''});
  }
  const eps = [...g.eps];
  for (const x of raw) {
    if (!sameSeries(x.title, g.name) || BAD_LANG.test(norm(x.title))) continue;
    const p = parseEp(x.title); if (!p || eps.some(e => e.n === p.n)) continue;
    eps.push({...x, n:p.n});
  }
  const audio = await audioMap(eps.map(e => e.id));
  const ok = eps.filter(e => isVertical(e.id) && (!audio[e.id] || /^es/i.test(audio[e.id]))).sort((a, b) => a.n - b.n);
  ytCacheSet(ck, ok);
  return ok;
}

/* Series propias o licenciadas (propias.js): las únicas que usan monedas */
// Modo prueba: la serie de demostración solo aparece con ?demo en la dirección (se recuerda; ?demo=0 lo quita)
const DEMO = (() => {
  const m = location.search.match(/[?&]demo(?:=([^&]*))?/);
  try {
    if (m) { if (m[1] === '0') localStorage.removeItem('reelflix-demo'); else localStorage.setItem('reelflix-demo', '1'); }
    return localStorage.getItem('reelflix-demo') === '1';
  } catch { return !!m && m[1] !== '0'; }
})();
const OWN = (window.REELFLIX_PROPIAS || []).filter(g => g && g.key && Array.isArray(g.eps) && g.eps.length && (!g.demo || DEMO));
function ownHTML(){
  if (!OWN.length) return '';
  return `<h2>Series REELFLIX <small class="pwtag">Cap. 1–${Wallet.FREE_EPS} gratis · 🪙 <span class="wcoins">${Wallet.coins}</span></small></h2>
    <div class="wearn mini">${Wallet.dailyBtn('sm')}${Wallet.adBtn('sm')}</div><div class="vgrid">${OWN.map((g, i) => {
    const pr = miniProg[g.key];
    return `<button class="vtile own" type="button" data-own="${i}" style="${g.thumb ? `background-image:url(&quot;${esc(g.thumb)}&quot;)` : ''}">
      <i>${esc(pr ? `Cap. ${pr.n}` : `${g.eps.length} cap.`)}</i><span>${esc(g.name)}<br><small style="font-weight:400">${esc(g.ch || '')}</small></span></button>`;
  }).join('')}</div>`;
}
/* Datos de minidramas: una búsqueda por día (el servidor la comparte entre todos) */
const miniInflight = {};
const vertOnly = d => d && {...d, series:(d.series || []).map(g => ({...g, eps:g.eps.filter(e => isVertical(e.id))})).filter(g => g.eps.length), loose:(d.loose || []).filter(x => isVertical(x.id)), l:[]};
function miniCached(set, any){ try { const o = JSON.parse(localStorage.getItem(YTC + 'mini2-' + set)); if (o && o.v && (any || Date.now() - o.at < 864e5)) return vertOnly(o.v); } catch {} return null; }
/* Cualquier grupo de minidramas ya guardado (para cuando YouTube no responde) */
function miniAnyCached(){
  for (let i = 0; i < MINI_SETS.length; i++) { const d = miniCached((miniSet + i) % MINI_SETS.length, true); if (d && (d.series.length || d.loose.length)) return d; }
  return null;
}
function fetchMiniData(set){
  return miniInflight[set] ||= (async () => {
    try {
      const s = MINI_SETS[set];
      const g = groupSeries(await keepSpanish(await miniSearch(s.s, 'short', 50)));
      const data = {series:g.series, loose:g.loose, l:[]};
      ytCacheSet('mini2-' + set, data);
      return data;
    } finally { delete miniInflight[set]; }
  })();
}
async function loadMini(next){
  const box = $('#miniBox');
  if (!HAS_YT()) { box.innerHTML = ownHTML() + ytKeyCard(false); bindYtKey(box, () => loadMini()); return; }
  if (next) { miniSet = (miniSet + 1) % MINI_SETS.length; try { localStorage.setItem('reelflix-miniset', miniSet); } catch {} }
  let data = miniCached(miniSet);
  if (!data) {
    const set = miniSet;
    box.innerHTML = '<div class="empty">Buscando minidramas…</div>';
    try { data = await fetchMiniData(set); }
    catch (e) {
      data = miniAnyCached();
      if (data) { if (set !== miniSet) return; miniSeries = data.series; miniLoose = data.loose; miniLong = []; renderMini(); toast(ytErrMsg(e)); return; }
      if (ytBadKey(e)) { box.innerHTML = ownHTML() + ytKeyCard(true); bindYtKey(box, () => loadMini()); }
      else box.innerHTML = ownHTML() + `<div class="empty">${ytErrMsg(e)}</div>`;
      return;
    }
    if (set !== miniSet) return;
  }
  miniSeries = data.series || []; miniLoose = data.loose || []; miniLong = data.l || [];
  renderMini();
}
function renderMini(){
  const box = $('#miniBox');
  const card = (g, i) => {
    const pr = miniProg[g.key];
    const badge = `Cap. ${pr ? pr.n : g.eps[0].n}`;
    return `<button class="vtile" type="button" data-ser="${i}" style="${g.thumb ? `background-image:url(&quot;${esc(g.thumb)}&quot;)` : ''}">
      <i>${esc(badge)}</i><span>${esc(g.name)}<br><small style="font-weight:400">${esc(g.ch)}</small></span></button>`;
  };
  const cont = miniSeries.map((g, i) => [g, i]).filter(([g]) => miniProg[g.key]).sort((a, b) => miniProg[b[0].key].at - miniProg[a[0].key].at);
  box.innerHTML = ownHTML() +
    (cont.length ? `<h2>Continuar viendo</h2><div class="vgrid">${cont.map(([g, i]) => card(g, i)).join('')}</div>` : '')
    + (miniSeries.length ? `<h2>De YouTube · verticales</h2><div class="vgrid">${miniSeries.map(card).join('')}</div>` : '')
    + (miniLong.length ? `<h2>Completos</h2><div class="yteps">${miniLong.map((x, i) => `<button class="ytep" type="button" data-mlong="${i}">
        <div class="th" style="${x.thumb ? `background-image:url(&quot;${esc(x.thumb)}&quot;)` : ''}"></div>
        <span>${esc(x.title)}<br><small>${esc(x.ch)}</small></span></button>`).join('')}</div>` : '')
    + (miniLoose.length ? `<h2>Más videos verticales</h2><div class="vgrid">${miniLoose.map((x, i) => `<button class="vtile" type="button" data-loose="${i}" style="${x.thumb ? `background-image:url(&quot;${esc(x.thumb)}&quot;)` : ''}"><span>${esc(x.title)}</span></button>`).join('')}</div>` : '')
    + (!miniSeries.length && !miniLong.length && !miniLoose.length ? '<div class="empty">No hay minidramas ahora. Toca 🔄 Otros.</div>' : '');
  drawMiniRow();
}
$('#miniNext').addEventListener('click', () => loadMini(true));
/* Fila de minidramas en Inicio (solo con lo ya guardado: no gasta búsquedas de YouTube) */
let homeMini = [], miniRowTried = false;
function drawMiniRow(){
  const row = $('#miniRow'); if (!row) return;
  homeMini = miniSeries.length ? miniSeries : ((miniAnyCached() || {}).series || []);
  if (!homeMini.length && HAS_YT() && !miniRowTried) {
    miniRowTried = true;
    $('#miniTiles').innerHTML = skeleton(5); row.hidden = false;
    fetchMiniData(miniSet).then(drawMiniRow, drawMiniRow);
    return;
  }
  const tiles = homeMini.slice(0, 12).map((g, i) => `<button class="poster mini" type="button" data-miniopen="${i}" aria-label="${esc(g.name)}">
      ${g.thumb ? `<img src="${esc(g.thumb)}" alt="" loading="lazy">` : ''}<span class="fr">Cap. ${miniProg[g.key] ? miniProg[g.key].n : g.eps[0].n}</span><span class="pt">${esc(g.name)}</span></button>`).join('');
  $('#miniTiles').innerHTML = tiles + `<button class="poster noimg" type="button" data-v="mini"><span class="pt">${tiles ? 'Ver todos →' : 'Ver minidramas →'}</span></button>`;
  row.hidden = false;
}
document.addEventListener('click', e => {
  const m = e.target.closest('[data-miniopen]'); if (!m) return;
  const g = homeMini[+m.dataset.miniopen]; if (g) openMiniSeries(g, m);
});
/* Abre una serie de minidramas en el visor vertical, donde iba */
async function openMiniSeries(g, el){
  if (el.disabled) return;
  el.disabled = true; const badge = el.querySelector('i, .fr'); const old = badge && badge.textContent;
  if (badge) badge.textContent = 'Cargando…';
  try {
    const eps = await loadSeriesEps(g);
    feedItems = eps.length ? eps : g.eps;
    feedSeries = g;
    const pr = miniProg[g.key];
    feedIdx = pr ? Math.max(0, feedItems.findIndex(x => x.n === pr.n)) : 0;
    go('feed');
  } catch (err) { if (badge) { badge.textContent = ytErrMsg(err); setTimeout(() => { badge.textContent = old; }, 4000); } return; }
  finally { el.disabled = false; }
  if (badge) badge.textContent = old;
}
$('#miniBox').addEventListener('click', async e => {
  const o = e.target.closest('[data-own]');
  if (o) {
    const g = OWN[+o.dataset.own]; if (!g) return;
    feedItems = g.eps; feedSeries = g;
    const pr = miniProg[g.key];
    feedIdx = pr ? Math.max(0, g.eps.findIndex(x => x.n === pr.n)) : 0;
    go('feed'); return;
  }
  const s = e.target.closest('[data-ser]');
  if (s) { const g = miniSeries[+s.dataset.ser]; if (g) openMiniSeries(g, s); return; }
  const lo = e.target.closest('[data-loose]');
  if (lo) { feedItems = miniLoose; feedSeries = null; feedIdx = +lo.dataset.loose; go('feed'); return; }
  const l = e.target.closest('[data-mlong]');
  if (l) { const x = miniLong[+l.dataset.mlong]; playTemp(x.title, 'https://www.youtube.com/watch?v=' + x.id); }
});

/* Visor vertical: desliza para cambiar de capítulo */
let feedObs = null, feedActive = -1;
function openFeed(){
  const list = $('#feedList');
  $('#feed').hidden = false;
  document.body.style.overflow = 'hidden';
  const total = feedItems.length;
  list.innerHTML = feedItems.map((x, i) => `<div class="slide" data-i="${i}" style="${x.thumb ? `background-image:url(&quot;${esc(x.thumb)}&quot;)` : ''}">
      <div class="tap"></div><div class="pz">▶</div>${Wallet.canWatch(feedSeries, x) ? '' : Wallet.paywallHTML(feedSeries, x)}
      <div class="cap">${feedSeries ? `${esc(feedSeries.name)}<small>Capítulo ${x.n} · ${i + 1} de ${total}</small>` : `${esc(x.title)}<small>${esc(x.ch)} · ${i + 1} de ${total}</small>`}</div></div>`).join('')
    + (feedSeries ? `<div class="slide end"><div class="cap" style="position:static;background:none;text-align:center;padding:24px">Terminaste los capítulos disponibles de ${esc(feedSeries.name)}<small>Busca otra serie en Minidramas</small></div></div>` : '');
  feedActive = -1;
  feedObs && feedObs.disconnect();
  feedObs = new IntersectionObserver(es => { for (const en of es) if (en.isIntersecting && en.intersectionRatio > .6 && en.target.dataset.i) activate(+en.target.dataset.i); }, {root:list, threshold:[.6]});
  for (const sl of list.children) feedObs.observe(sl);
  requestAnimationFrame(() => { list.scrollTop = feedIdx * list.clientHeight; activate(feedIdx); });
  if (!(feedSeries && feedSeries.own)) loadYT().catch(() => { if (!$('#feed').hidden) toast(BLOCK_MSG()); });
}
function activate(i){
  if (i === feedActive) return;
  feedActive = i; feedIdx = i;
  if (feedSeries && feedItems[i]) { miniProg[feedSeries.key] = {n:feedItems[i].n, at:Date.now()}; saveProg(); }
  for (const sl of $('#feedList').children) {
    if (!sl.dataset.i) continue;
    const on = +sl.dataset.i === i;
    const fr = sl.querySelector('iframe, video');
    if (on && !fr) {
      const x = feedItems[i];
      if (!Wallet.canWatch(feedSeries, x)) continue;   // bloqueado: no se reproduce, queda el paywall
      stat('minidrama', 'mini:' + (feedSeries && feedSeries.key) + ':' + (x.id || x.n));
      if (x.src) {
        const v = document.createElement('video');
        v.src = x.src; v.autoplay = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.preload = 'auto';
        v.onended = () => { if (+sl.dataset.i === feedActive) feedMove(1); };
        sl.insertBefore(v, sl.firstChild); sl.classList.remove('paused');
        v.play().catch(() => sl.classList.add('paused'));
        continue;
      }
      const f = document.createElement('iframe');
      f.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(x.id)}?autoplay=1&playsinline=1&rel=0&controls=0&modestbranding=1&enablejsapi=1&hl=es&cc_lang_pref=es&origin=${encodeURIComponent(location.origin)}`;
      f.allow = 'autoplay; encrypted-media; picture-in-picture'; f.title = x.title;
      f.onload = () => { try { f.contentWindow.postMessage(JSON.stringify({event:'listening', id:i, channel:'widget'}), '*'); } catch {} };
      sl.insertBefore(f, sl.firstChild);
      sl.classList.remove('paused');
    } else if (!on && fr) { fr.remove(); sl.classList.remove('paused'); }
  }
}
function ytCmd(sl, func){
  const v = sl && sl.querySelector('video');
  if (v) { func === 'pauseVideo' ? v.pause() : v.play().catch(() => {}); return; }
  const f = sl && sl.querySelector('iframe'); if (f) try { f.contentWindow.postMessage(JSON.stringify({event:'command', func, args:[]}), '*'); } catch {}
}
/* Paywall: desbloquear con monedas o con un anuncio */
function unlockSlide(sl){
  const pw = sl.querySelector('.paywall'); pw && pw.remove();
  if (+sl.dataset.i === feedActive) { feedActive = -1; activate(+sl.dataset.i); }
}
function refreshPaywalls(){
  if ($('#feed').hidden || !feedSeries) return;
  for (const sl of $('#feedList').children) {
    const pw = sl.querySelector('.paywall'); if (!pw) continue;
    const x = feedItems[+sl.dataset.i];
    if (Wallet.canWatch(feedSeries, x)) unlockSlide(sl); else pw.outerHTML = Wallet.paywallHTML(feedSeries, x);
  }
}
document.addEventListener('wallet', refreshPaywalls);
$('#feedList').addEventListener('click', e => {
  const pb = e.target.closest('[data-unlock], [data-ad]');
  if (pb) {
    const sl = pb.closest('.slide'), x = feedItems[+sl.dataset.i], ser = feedSeries;
    if (pb.hasAttribute('data-unlock')) { if (Wallet.spend(ser, x)) unlockSlide(sl); }
    else Wallet.showAd(() => { Wallet.grantByAd(ser, x); unlockSlide(sl); });
    return;
  }
  const sl = e.target.closest('.slide'); if (!sl || !e.target.closest('.tap')) return;
  const paused = sl.classList.toggle('paused');
  ytCmd(sl, paused ? 'pauseVideo' : 'playVideo');
});
function feedMove(d){ const list = $('#feedList'); const n = Math.max(0, Math.min(list.children.length - 1, feedActive + d)); list.scrollTo({top:n * list.clientHeight, behavior:'smooth'}); }
$('#feedUp').onclick = () => feedMove(-1);
$('#feedDown').onclick = () => feedMove(1);
$('#feedClose').onclick = () => { if (location.hash === '#feed' && history.length > 1) history.back(); else go('mini'); };
addEventListener('keydown', e => { if ($('#feed').hidden) return; if (e.key === 'ArrowDown') { e.preventDefault(); feedMove(1); } if (e.key === 'ArrowUp') { e.preventDefault(); feedMove(-1); } if (e.key === 'Escape') $('#feedClose').click(); });
// Cuando termina un capítulo, pasa solo al siguiente
addEventListener('message', e => {
  let host = ''; try { host = new URL(e.origin).hostname; } catch {}
  if (!/youtube(-nocookie)?\.com$/.test(host) || $('#feed').hidden) return;
  let d; try { d = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; } catch { return; }
  const st = d && (d.event === 'onStateChange' ? d.info : d.event === 'infoDelivery' && d.info ? d.info.playerState : undefined);
  if (st === 0) feedMove(1);
});
function closeFeed(){
  if ($('#feed').hidden) return;
  feedObs && feedObs.disconnect();
  $('#feedList').innerHTML = '';
  $('#feed').hidden = true;
  document.body.style.overflow = '';
  feedActive = -1;
  if (view === 'mini' || location.hash === '#mini') renderMini();
}

/* ---------- Enlaces que se pueden ver dentro ---------- */
function embed(raw){
  let u; try { u = new URL(String(raw).trim()); } catch { return null; }
  const h = u.hostname.replace(/^www\.|^m\./, '');
  const lst = u.searchParams.get('list');
  if (h === 'youtube.com' || h === 'youtu.be' || h === 'music.youtube.com') {
    let id = h === 'youtu.be' ? u.pathname.slice(1) : u.searchParams.get('v');
    const m = u.pathname.match(/^\/(?:embed|shorts|live)\/([\w-]{6,})/); if (m) id = m[1];
    if (id && !/^[\w-]{6,}$/.test(id)) id = null;
    if (!id && !lst) return null;
    const src = id ? `https://www.youtube-nocookie.com/embed/${id}${lst ? '?list=' + encodeURIComponent(lst) : ''}`
                   : `https://www.youtube-nocookie.com/embed/videoseries?list=${encodeURIComponent(lst)}`;
    return {kind:'YouTube', id, list:lst, src};
  }
  if (h.endsWith('facebook.com') || h === 'fb.watch') {
    if (h === 'fb.watch' || /\/videos?\/|\/watch|\/reel\/|\/share\/(v|r)\//.test(u.pathname))
      return {kind:'Facebook', src:'https://www.facebook.com/plugins/video.php?show_text=false&autoplay=true&allowfullscreen=true&href=' + encodeURIComponent(u.toString())};
  }
  if (h === 'archive.org') {
    const m = u.pathname.match(/^\/(?:details|embed)\/([^/?#]+)/);
    if (m) return {kind:'Internet Archive', src:`https://archive.org/embed/${encodeURIComponent(decodeURIComponent(m[1]))}?playlist=1`};
  }
  return null;
}

/* ---------- Reproductor con progreso ---------- */
let yt = null, tick = null, ytReady = null, epCtx = null, pendingCtx = null, curEmbed = null, nextTimer = null, watchdog = null, fallbackSrc = '';
function toast(t){
  const el = document.createElement('div'); el.className = 'wtoast'; el.textContent = t;
  document.body.appendChild(el); setTimeout(() => el.remove(), 4500);
}
/* Mensaje claro cuando un video no se puede ver */
function playerProblem(kind, canForce){
  stat('fallo_video', 'fallo:' + (current && current.url) + ':' + (current && current.ep || ''));
  const box = $('#pNext'), nx = nextOfCtx();
  const brave = !!navigator.brave;
  const msg = kind === 'owner'
    ? ['No se puede ver aquí', 'Su dueño no lo permite fuera de YouTube.']
    : ['El video no cargó', brave ? 'Brave lo bloquea: apaga el escudo 🦁.' : 'Revisa tu internet o ábrela en Chrome.'];
  $('#playerBox').style.visibility = 'hidden';
  box.hidden = false;
  box.innerHTML = `<div><b>${esc(msg[0])}</b><small>${esc(msg[1])}</small><div class="acts">
    ${nx ? `<button class="btn p" type="button" data-nx="go">Ver el capítulo ${nx.n}</button>` : ''}
    <button class="btn b" type="button" data-nx="retry">Reintentar</button>
    ${canForce ? '<button class="btn b" type="button" data-nx="force">Intentar de todos modos</button>' : ''}</div></div>`;
}
const BLOCK_MSG = () => navigator.brave ? 'Brave bloquea el video: apaga el escudo 🦁.' : 'Tu navegador bloquea YouTube. Ábrela en Chrome.';
function loadYT(){
  return ytReady ||= new Promise((res, rej) => {
    if (window.YT && YT.Player) return res();
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { res(); try { prev && prev(); } catch {} };
    const sc = document.createElement('script');
    sc.src = 'https://www.youtube.com/iframe_api';
    sc.onerror = () => { ytReady = null; sc.remove(); rej(); };
    document.head.appendChild(sc);
    setTimeout(() => { if (!(window.YT && YT.Player)) { ytReady = null; rej(); } }, 15000);
  });
}
function epText(it){
  const parts = [];
  if (it.ep != null) parts.push('Capítulo ' + (it.ep + 1));
  if (it.epTitle) parts.push(it.epTitle);
  if (it.time > 5) parts.push('ibas en ' + fmt(it.time));
  return parts.join(' · ');
}
function track(){
  if (!current || !yt || !yt.getCurrentTime) return;
  try {
    const t = yt.getCurrentTime(), d = yt.getDuration();
    if (t > 0) { current.time = t; current.dur = d; }
    const idx = yt.getPlaylistIndex ? yt.getPlaylistIndex() : -1;
    if (idx >= 0) current.ep = idx;
    const vd = yt.getVideoData && yt.getVideoData();
    if (vd && vd.title) current.epTitle = vd.title;
    current.seen = Date.now();
    save();
    $('#nowEp').textContent = epText(current);
  } catch {}
}
function plainFrame(src){
  const f = document.createElement('iframe');
  if (/youtube-nocookie\.com/.test(src)) src += (src.includes('?') ? '&' : '?') + 'hl=es&cc_lang_pref=es';
  f.src = src; f.title = 'Reproductor';
  f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
  f.allowFullscreen = true; f.referrerPolicy = 'strict-origin-when-cross-origin';
  $('#playerBox').replaceChildren(f);
}
function startPlayer(it){
  const e = embed(it.url); if (!e) return;
  playing = true; curEmbed = e;
  $('#nowWrap').hidden = false;
  document.body.style.overflow = 'hidden';
  hideNextCard(); $('#pEps').hidden = true;
  $('#nowWrap').classList.toggle('noapi', e.kind !== 'YouTube');
  setPlayIcon(true); updateNav();
  $('#nowTitle').textContent = it.t;
  $('#nowEp').textContent = epText(it);
  $('#extLink').href = it.url;
  $('#extLink').hidden = e.kind === 'YouTube' || e.kind === 'Facebook';
  it.seen = Date.now(); save();
  stat('ver', 'ver:' + it.url + ':' + (it.ep || ''));
  if (e.kind === 'Facebook') { plainFrame(e.src + '&width=' + Math.max(320, Math.round($('#playerBox').clientWidth || 640))); return; }
  if (e.kind !== 'YouTube') { plainFrame(e.src); return; }
  let ok = false;
  clearTimeout(watchdog);
  watchdog = setTimeout(() => { if (current === it && playing && !ok) playerProblem('blocked'); }, 20000);
  loadYT().then(() => {
    if (current !== it || !playing) return;
    const div = document.createElement('div');
    $('#playerBox').replaceChildren(div);
    const vars = {autoplay:1, playsinline:1, rel:0, fs:0, iv_load_policy:3, hl:'es', cc_lang_pref:'es', start:Math.floor(it.time > 5 ? it.time - 3 : 0)};
    const opts = {host:'https://www.youtube-nocookie.com', playerVars:vars,
      events:{onReady: () => { ok = true; updateNav(); },
        onStateChange: ev => {
          ok = true;
          setPlayIcon(ev.data === 1 || ev.data === 3);
          if (ev.data === 0) { current.time = 0; save(); if (!e.list) endOfEpisode(); }
          track(); updateNav();
        },
        onError: ev => {
          let last = false; try { const pl = yt.getPlaylist(); last = pl && yt.getPlaylistIndex() >= pl.length - 1; } catch {}
          if ([100, 101, 150].includes(ev.data) && e.list && !last) {
            $('#nowEp').textContent = 'Bloqueado por su dueño. Pasando al siguiente…';
            setTimeout(() => { try { yt.nextVideo(); } catch {} }, 2500);
          } else {
            ok = true;
            if (it.movie && e.id) markBadVideo(e.id);
            const alt = it.alts && it.alts.shift();
            if (alt) {   // probar otra copia del mismo capítulo
              it.url = 'https://www.youtube.com/watch?v=' + alt.id;
              it.epTitle = (it.label ? it.label + ' · ' : '') + alt.title; it.time = 0; save();
              $('#nowEp').textContent = 'Copia bloqueada. Probando otra…';
              setTimeout(() => { if (current === it) restart(it, epCtx); }, 1200);
            } else { if (it.movie) dropMovie(it.movie); playerProblem('owner'); }
          }
        }}};
    if (e.list) { vars.listType = 'playlist'; vars.list = e.list; vars.index = it.ep || 0; if (e.id && it.ep == null) opts.videoId = e.id; }
    else opts.videoId = e.id;
    yt = new YT.Player(div, opts);
    clearInterval(tick); tick = setInterval(track, 5000);
  }).catch(() => {
    // Si no carga el control de YouTube, se intenta el video simple y se explica el problema si tampoco carga
    if (current !== it || !playing) return;
    ok = true; clearTimeout(watchdog);
    $('#nowWrap').classList.add('noapi');
    fallbackSrc = e.src + (e.src.includes('?') ? '&' : '?') + 'start=' + Math.floor(it.time || 0) + (e.list && it.ep ? '&index=' + it.ep : '');
    playerProblem('blocked', true);
  });
}
function stopPlayer(){
  if (!playing) return;
  clearTimeout(watchdog);
  hideNextCard(); $('#pEps').hidden = true;
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  try { screen.orientation.unlock(); } catch {}
  document.body.style.overflow = '';
  track();
  clearInterval(tick); tick = null;
  try { yt && yt.destroy(); } catch {}
  yt = null; playing = false;
  $('#playerBox').replaceChildren();
  $('#nowWrap').hidden = true;
}
function play(id){
  const it = byId(id); if (!it) return;
  epCtx = pendingCtx; pendingCtx = null;
  if (!it.url || !embed(it.url)) {
    if (it.tmdb) { go('serie-' + it.tmdb); return; }
    if (it.movie) { go('peli-' + it.movie); return; }
    const a = document.createElement('a'); a.href = it.url; a.target = '_blank'; a.rel = 'noopener'; a.click();
    it.seen = Date.now(); save(); renderLists(); return;
  }
  if (playing) stopPlayer();
  current = it;
  if (location.hash === '#ver') show('ver'); else location.hash = 'ver';
}
/* ---------- Controles del reproductor ---------- */
function setPlayIcon(on){ const b = $('#pPlay'); b.textContent = on ? '❚❚' : '▶'; b.setAttribute('aria-label', on ? 'Pausar' : 'Reproducir'); }
const plItems = () => {
  if (!curEmbed || !curEmbed.list) return null;
  return (ytState && ytState.sel === curEmbed.list && ytState.items) || ytCacheGet('pl-' + curEmbed.list) || null;
};
function nextOfCtx(){
  if (!epCtx) return null;
  const i = epCtx.eps.findIndex(x => x.n === epCtx.n);
  return i >= 0 ? epCtx.eps[i + 1] || null : null;
}
function updateNav(){
  const isPl = !!(curEmbed && curEmbed.list);
  let hasNext = false;
  if (isPl) { try { const pl = yt && yt.getPlaylist && yt.getPlaylist(); hasNext = !pl || yt.getPlaylistIndex() < pl.length - 1; } catch { hasNext = true; } }
  else hasNext = !!nextOfCtx();
  $('#pNextBtn').disabled = !hasNext;
  $('#pEpsBtn').disabled = !(isPl || (epCtx && epCtx.eps.length));
}
/* Cambia de capítulo sin salir del reproductor */
function restart(it, ctx){
  clearInterval(tick); tick = null;
  try { yt && yt.destroy(); } catch {}
  yt = null; playing = false; current = it; epCtx = ctx;
  startPlayer(it);
}
async function playCtxEp(n){
  const c = epCtx; if (!c) return;
  hideNextCard(); $('#pEps').hidden = true;
  clearInterval(tick); tick = null;   // que el tiempo del capítulo anterior no pase al nuevo
  $('#nowEp').textContent = `Buscando el capítulo ${n}…`;
  try {
    const it = await prepEpisode(c.d, c.season, n);
    if (!it) { $('#nowEp').textContent = `No se encontró el capítulo ${n}.`; return; }
    restart(it, {...c, n});
  } catch (err) { $('#nowEp').textContent = ytErrMsg(err); }
}
function nextEpisode(){
  if (curEmbed && curEmbed.list) { try { yt.nextVideo(); } catch {} return; }
  const nx = nextOfCtx(); if (nx) playCtxEp(nx.n);
}
/* Al terminar un capítulo: cuenta regresiva hacia el siguiente */
function endOfEpisode(){
  const nx = nextOfCtx(); if (!nx) return;
  let left = 8;
  const box = $('#pNext');
  $('#playerBox').style.visibility = 'hidden';
  box.hidden = false;
  const draw = () => { box.innerHTML = `<div><small>Siguiente capítulo en ${left} s</small><b>${esc(nx.name)}</b><small></small>
    <div class="acts"><button class="btn p" type="button" data-nx="go">▶ Ver ahora</button><button class="btn b" type="button" data-nx="no">Cancelar</button></div></div>`; };
  draw();
  nextTimer = setInterval(() => { left--; if (left <= 0) { hideNextCard(); playCtxEp(nx.n); } else draw(); }, 1000);
}
function hideNextCard(){ clearInterval(nextTimer); nextTimer = null; $('#pNext').hidden = true; $('#pNext').innerHTML = ''; $('#playerBox').style.visibility = ''; }
$('#pNext').addEventListener('click', e => {
  const b = e.target.closest('[data-nx]'); if (!b) return;
  const nx = nextOfCtx(); hideNextCard();
  if (b.dataset.nx === 'go' && nx) playCtxEp(nx.n);
  if (b.dataset.nx === 'retry' && current) { ytReady = null; restart(current, epCtx); }
  if (b.dataset.nx === 'force' && fallbackSrc) plainFrame(fallbackSrc);
});
function openEps(){
  const box = $('#pEpsList');
  let html = '';
  if (curEmbed && curEmbed.list) {
    let cur = -1; try { cur = yt.getPlaylistIndex(); } catch {}
    const items = plItems();
    html = items && items.length
      ? items.map(x => `<button class="pep${x.pos === cur ? ' on' : ''}" type="button" data-pep="${x.pos}"><div class="th" style="${x.thumb ? `background-image:url(&quot;${esc(x.thumb)}&quot;)` : ''}"></div><span><b>${x.pos + 1}.</b> ${esc(x.title)}</span></button>`).join('')
      : '<div class="empty">Usa ⏭ para cambiar de capítulo.</div>';
  } else if (epCtx) {
    html = epCtx.eps.map(x => `<button class="pep${x.n === epCtx.n ? ' on' : ''}" type="button" data-pen="${x.n}"><span><b>${esc(x.name)}</b></span></button>`).join('');
  }
  box.innerHTML = html;
  $('#pEps').hidden = false;
  const on = box.querySelector('.on'); on && on.scrollIntoView({block:'center'});
}
$('#pEpsList').addEventListener('click', e => {
  const a = e.target.closest('[data-pep]'), b = e.target.closest('[data-pen]');
  if (a) { $('#pEps').hidden = true; try { yt.playVideoAt(+a.dataset.pep); } catch {} }
  if (b) playCtxEp(+b.dataset.pen);
});
$('#pEpsClose').addEventListener('click', () => { $('#pEps').hidden = true; });
$('#pBar').addEventListener('click', e => {
  const b = e.target.closest('[data-pc]'); if (!b || b.disabled) return;
  const c = b.dataset.pc;
  if (c === 'eps') return openEps();
  if (c === 'next') return nextEpisode();
  if (!yt || !yt.getCurrentTime) return;
  try {
    const t = yt.getCurrentTime();
    if (c === 'back10') yt.seekTo(Math.max(0, t - 10), true);
    if (c === 'fwd10') yt.seekTo(t + 10, true);
    if (c === 'toggle') { if (yt.getPlayerState() === 1) { yt.pauseVideo(); setPlayIcon(false); } else { yt.playVideo(); setPlayIcon(true); } }
  } catch {}
});
$('#pFull').addEventListener('click', async () => {
  const w = $('#nowWrap');
  try {
    if (document.fullscreenElement) { await document.exitFullscreen(); try { screen.orientation.unlock(); } catch {} return; }
    if (!w.requestFullscreen && !w.webkitRequestFullscreen) { toast('Gira el celular para ver el video más grande.'); return; }
    await (w.requestFullscreen ? w.requestFullscreen() : w.webkitRequestFullscreen());
    await screen.orientation.lock('landscape');
  } catch {}
});
$('#close').addEventListener('click', () => { if (location.hash === '#ver' && history.length > 1) history.back(); else go('lista'); });

/* ---------- Mi lista (vista) ---------- */
function tileFor(it, preferPlay){
  const e = it.url ? embed(it.url) : null;
  const c = e ? (e.kind === 'YouTube' ? ['#4da3ff','#0d3c94'] : ['#6fb6ff','#123a80']) : ['#2a4d8f','#0a1630'];
  const pct = it.dur ? Math.min(100, Math.round(100 * (it.time || 0) / it.dur)) : 0;
  const pic = it.backdrop ? img('w780', it.backdrop) : (it.thumb || '');
  const ficha = it.tmdb ? `data-serie="${+it.tmdb}"` : it.movie ? `data-peli="${+it.movie}"` : '';
  const act = (preferPlay && e) || !ficha ? `data-play="${esc(it.id)}"` : ficha;
  const right = e ? (it.time > 5 ? '▶ Seguir' : '▶ Ver') : ficha ? 'Ver ficha' : 'Abrir ↗';
  const left = it.movie ? 'Película' : e ? e.kind : it.tmdb ? 'Serie' : hostOf(it.url);
  return `<button class="tile${pic ? ' img' : ''}" ${act}>
    <div class="bgc" style="background:${pic ? `url(&quot;${esc(pic)}&quot;) center/cover` : grad(c[0], c[1])}"></div>
    ${it.ep != null ? `<span class="ep">Cap. ${it.ep + 1}</span>` : ''}
    <div class="nm">${esc(it.t)}</div>
    <div class="ft"><span>${esc(left)}</span><span>${right}</span></div>
    ${pct ? `<div class="prog"><i style="width:${pct}%"></i></div>` : ''}
  </button>`;
}
function renderLists(){
  const cont = list.filter(i => i.seen && i.url).sort((a, b) => b.seen - a.seen);
  $('#contRow').hidden = !cont.length;
  $('#contTiles').innerHTML = cont.map(it => tileFor(it, true)).join('');
  $('#mineRow').hidden = !list.length;
  $('#mineTiles').innerHTML = list.map(it => tileFor(it, false)).join('');
  const g = $('#mine');
  if (!list.length) { g.innerHTML = '<div class="empty">Tu lista está vacía. Toca “+ Mi lista” en una serie.</div>'; return; }
  g.innerHTML = list.map(it => `<div class="item">${tileFor(it, true)}
    <div class="info"><b>${esc(it.t)}</b><small>${esc(epText(it) || (it.url ? hostOf(it.url) : 'Sin enlace de capítulos'))}</small>
      <div class="acts">
        ${it.tmdb ? `<button class="btn b sm" data-serie="${+it.tmdb}">Ver ficha</button>` : it.movie ? `<button class="btn b sm" data-peli="${+it.movie}">Ver ficha</button>` : ''}
        <button class="btn b sm" data-del="${esc(it.id)}" aria-label="Quitar ${esc(it.t)}">Quitar</button>
      </div></div></div>`).join('');
}
document.addEventListener('click', e => {
  const p = e.target.closest('[data-play]');
  if (p) { play(p.dataset.play); return; }
  const d = e.target.closest('[data-del]'); if (!d) return;
  const idx = list.findIndex(i => i.id === d.dataset.del); if (idx < 0) return;
  const removed = list.splice(idx, 1)[0]; save(); renderLists();
  $('#msg').innerHTML = `Quitaste “${esc(removed.t)}”. <a href="#" id="undo">Deshacer</a>`;
  $('#undo').onclick = ev => { ev.preventDefault(); list.splice(idx, 0, removed); save(); renderLists(); $('#msg').textContent = ''; };
});
$('#af').addEventListener('submit', e => {
  e.preventDefault();
  const t = $('#t').value.trim(), url = $('#u').value.trim();
  try { const u = new URL(url); if (!/^https?:$/.test(u.protocol)) throw 0; } catch { $('#msg').textContent = 'Ese enlace no es válido. Debe empezar con https://'; return; }
  list.unshift({id:String(uid++), t, url}); save(); renderLists();
  $('#msg').textContent = embed(url) ? `“${t}” se agregó y se puede ver aquí.` : `“${t}” se agregó. Se abrirá en su plataforma.`;
  $('#af').reset();
});

/* ---------- Respaldo ---------- */
const toCode = () => 'REELFLIX1:' + btoa(unescape(encodeURIComponent(JSON.stringify({v:3, k:TMDB_KEY || undefined, yk:YT_KEY || undefined, w:Wallet.export(),
  list:list.map(({id, t, url, tmdb, movie, poster, backdrop, ep, epTitle, time, dur, seen, sn, n}) => ({id, t, url, tmdb, movie, poster, backdrop, ep, epTitle, time, dur, seen, sn, n}))}))));
$('#bkCopy').addEventListener('click', async () => {
  const code = toCode();
  try { await navigator.clipboard.writeText(code); $('#msg').textContent = 'Respaldo copiado. Guárdalo en WhatsApp.'; }
  catch {
    $('#bkBox').hidden = false; $('#bkText').value = code; $('#bkText').select();
    let ok = false; try { ok = document.execCommand('copy'); } catch {}
    $('#msg').textContent = ok ? 'Respaldo copiado. Guárdalo en WhatsApp.' : 'Mantén presionado el texto y elige Copiar.';
  }
  $('#msg').scrollIntoView({block:'center'});
});
$('#bkShow').addEventListener('click', () => { $('#bkBox').hidden = false; $('#bkText').value = ''; $('#bkText').focus(); });
$('#bkLoad').addEventListener('click', () => {
  try {
    const raw = $('#bkText').value.trim().replace(/^REELFLIX1:/, '');
    const parsed = JSON.parse(decodeURIComponent(escape(atob(raw))));
    const data = Array.isArray(parsed) ? parsed : parsed && parsed.list;
    if (!Array.isArray(data)) throw 0;
    const newKey = !Array.isArray(parsed) && parsed.k && parsed.k !== TMDB_KEY ? parsed.k : null;
    let n = 0;
    for (const it of data) {
      if (!it || typeof it.t !== 'string') continue;
      if (typeof it.url !== 'string' && typeof it.tmdb !== 'number' && typeof it.movie !== 'number') continue;
      if (typeof it.url === 'string' && !/^https?:\/\//i.test(it.url)) continue;   // solo enlaces web
      if (list.some(x => (it.tmdb && x.tmdb === it.tmdb) || (it.movie && x.movie === it.movie) || (it.url && x.url === it.url))) continue;
      list.push({...it, id:String(uid++)}); n++;
    }
    save(); renderLists(); $('#bkBox').hidden = true;
    $('#msg').textContent = n ? `Se recuperaron ${n} series.` : 'Ya estaban en tu lista.';
    if (!Array.isArray(parsed) && parsed.w) Wallet.import(parsed.w);
    if (!Array.isArray(parsed) && parsed.yk && /^AIza/.test(parsed.yk)) { YT_KEY = parsed.yk; try { localStorage.setItem(YKEY, parsed.yk); } catch {} }
    if (newKey) setTimeout(() => saveKey(newKey), 1200);
  } catch { $('#msg').textContent = 'Respaldo no válido. Debe empezar por REELFLIX1:'; }
  $('#msg').scrollIntoView({block:'center'});
});

/* ---------- Instalar la app (PWA) ---------- */
{
  const UA = navigator.userAgent;
  const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const isIOS = /iphone|ipad|ipod/i.test(UA) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const inAppBrowser = /FBAN|FBAV|FB_IAB|Instagram|WhatsApp|Line\/|TikTok|Snapchat/i.test(UA);
  const NOKEY = 'reelflix-install-no';
  let prompt = null;
  const snoozed = () => { try { return Date.now() - (+localStorage.getItem(NOKEY) || 0) < 7 * 864e5; } catch { return false; } };
  function refresh(){
    const can = !IN_APP && !standalone();
    const offer = can && (prompt || isIOS || inAppBrowser);
    $('#installTop').hidden = !(offer && prompt);
    $('#installBox').hidden = !offer || snoozed();
    $('#installList').hidden = !can;
  }
  function steps(){
    let title = 'Agrégala a tu pantalla de inicio', li;
    if (inAppBrowser) {
      title = 'Primero ábrela en tu navegador';
      li = ['Toca los tres puntos <b>⋮</b> o el menú de arriba.', 'Elige <b>“Abrir en Chrome”</b> o <b>“Abrir en el navegador”</b>.', 'Ahí toca <b>📲 Instalar</b>.'];
    } else if (isIOS) {
      li = ['Abre REELFLIX en <b>Safari</b>.', 'Toca el botón <b>Compartir</b> (el cuadrado con la flecha hacia arriba ⬆️).', 'Elige <b>“Agregar a inicio”</b> y luego <b>“Agregar”</b>.'];
    } else if (/SamsungBrowser/i.test(UA)) {
      li = ['Toca el menú <b>☰</b> de abajo.', 'Elige <b>“Añadir página a”</b>.', 'Toca <b>“Pantalla de inicio”</b>.'];
    } else if (/Firefox/i.test(UA)) {
      li = ['Toca los tres puntos <b>⋮</b>.', 'Elige <b>“Instalar”</b> o <b>“Añadir a pantalla de inicio”</b>.'];
    } else {
      li = ['Toca los tres puntos <b>⋮</b> de arriba a la derecha.', 'Elige <b>“Instalar app”</b> o <b>“Agregar a la pantalla principal”</b>.', 'Confirma con <b>“Instalar”</b>.'];
    }
    $('#ihTitle').textContent = title;
    $('#ihWelcome').hidden = true; $('#ihSteps').hidden = false;
    $('#ihSteps').innerHTML = li.map(x => `<li>${x}</li>`).join('');
    $('#installHelp').hidden = false;
  }
  async function install(){
    $('#installHelp').hidden = true;
    if (prompt) {
      const p = prompt; prompt = null;
      try { p.prompt(); const r = await p.userChoice; if (r && r.outcome === 'dismissed') { try { localStorage.setItem(NOKEY, Date.now()); } catch {} } } catch {}
      refresh(); return;
    }
    steps();
  }
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); prompt = e; refresh(); });
  addEventListener('appinstalled', () => { stat('instalo', 'instalo'); prompt = null; refresh(); toast('¡REELFLIX quedó instalada!'); });
  document.addEventListener('click', e => { if (e.target.closest('[data-install], #installTop')) install(); });
  $('#installNo').addEventListener('click', () => { try { localStorage.setItem(NOKEY, Date.now()); } catch {} refresh(); });
  $('#ihClose').addEventListener('click', () => { $('#installHelp').hidden = true; });
  $('#installHelp').addEventListener('click', e => { if (e.target.id === 'installHelp') $('#installHelp').hidden = true; });
  refresh();
  // Quien llega por el QR o un enlace compartido (?instalar) ve primero la invitación a instalar
  if (/[?&]instalar\b/.test(location.search)) {
    history.replaceState(null, '', location.pathname + location.hash);
  stat('llego_qr');
    if (!IN_APP && !standalone()) setTimeout(() => {
      $('#ihTitle').textContent = 'Instala REELFLIX en tu celular';
      $('#ihWelcome').hidden = false; $('#ihSteps').hidden = true;
      $('#installHelp').hidden = false;
    }, 1800);
  }
  // Compartir la app con un enlace que invita a instalarla
  $('#shareApp').addEventListener('click', async () => {
    const url = location.origin + location.pathname + '?instalar';
    const text = 'Mira miniseries, novelas y minidramas gratis en español con REELFLIX. Instálala aquí:';
    try { if (navigator.share) { await navigator.share({title:'REELFLIX', text, url}); stat('compartio'); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(text + ' ' + url); stat('compartio'); toast('Enlace copiado.'); }
    catch { prompt0(url); }
  });
  function prompt0(url){ window.prompt('Copia este enlace:', url); }
}

// Con servidor, nadie necesita claves: se ocultan esos botones
if (SERVER) { $('#keyChange').hidden = true; $('#ytKeyChange').hidden = true; }

/* ---------- Monedas en Mi lista ---------- */
const drawWallet = () => { const b = $('#walletBox'); if (!b) return; b.hidden = !OWN.length; if (OWN.length) b.innerHTML = Wallet.cardHTML(); };  // sin series propias, las monedas no se muestran
document.addEventListener('wallet', drawWallet);
drawWallet();

/* ---------- Arranque ---------- */
buildRows();
drawMiniRow();
const heroP = loadHero();
show(location.hash.slice(1) || 'inicio');
const hideSplash = () => { const s = $('#splash'); if (!s) return; s.classList.add('out'); setTimeout(() => s.remove(), 450); };
Promise.race([heroP, new Promise(r => setTimeout(r, 1500))]).then(() => setTimeout(hideSplash, 150));
addEventListener('pagehide', track);
document.addEventListener('visibilitychange', () => { if (document.hidden) track(); });
/* ---------- Actualización: avisa cuando hay versión nueva (la app instalada no recarga sola) ---------- */
const APP_V = 36;
let swReg = null, updLast = 0, updReady = false;
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').then(r => { swReg = r; }).catch(() => {});
const busyPlaying = () => location.hash === '#ver' || !$('#feed').hidden;
function showUpdBar(){
  if (!updReady || $('#updBar') || busyPlaying()) return;
  const b = document.createElement('div'); b.id = 'updBar'; b.className = 'updbar';
  b.innerHTML = '<span>Hay una versión nueva</span><button class="btn p sm" type="button">Actualizar</button>';
  b.querySelector('button').onclick = () => { b.querySelector('button').textContent = 'Actualizando…'; location.reload(); };
  document.body.appendChild(b);
}
async function checkUpdate(manual){
  updLast = Date.now();
  try { swReg && swReg.update().catch(() => {}); } catch (_) {}
  try {
    const r = await fetch('index.html?u=' + Date.now(), { cache: 'no-store' });
    const m = (await r.text()).match(/versión web (\d+)/);
    const v = m ? +m[1] : 0;
    if (v > APP_V) { updReady = true; showUpdBar(); if (manual && busyPlaying()) toast('Hay una versión nueva'); }
    else if (manual) toast('Ya tienes la última versión (' + APP_V + ')');
  } catch (_) { if (manual) toast('Sin conexión. Intenta más tarde.'); }
}
setTimeout(checkUpdate, 10000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - updLast > 300000) checkUpdate(); });
addEventListener('hashchange', () => setTimeout(showUpdBar, 300));
new MutationObserver(() => setTimeout(showUpdBar, 300)).observe($('#feed'), { attributes: true, attributeFilter: ['hidden'] });
$('#updCheck').addEventListener('click', () => checkUpdate(true));
// Contador: una vez al día por celular (así "abrir" = personas distintas que usaron la app ese día)
try {
  const SK = 'reelflix-stat', d = new Date().toLocaleDateString('sv'), last = localStorage.getItem(SK);
  if (last !== d) {
    const evs = ['abrir'];
    if (STAT_NEW) evs.push('nuevo');
    if (IN_APP) evs.push('abrir_apk');
    else if (matchMedia('(display-mode: standalone)').matches || navigator.standalone) evs.push('abrir_instalada');
    localStorage.setItem(SK, d);
    setTimeout(() => stat(evs.join(',')), 3000);
  }
} catch {}
}
