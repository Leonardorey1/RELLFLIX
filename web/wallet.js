/* =========================================================================
   REELFLIX · Billetera de monedas y desbloqueo de capítulos
   Módulo independiente: solo se aplica a series PROPIAS o LICENCIADAS
   (las de propias.js con own:true). Los videos de YouTube nunca se bloquean.
   Todo se guarda en este teléfono (localStorage), igual que las claves.
   ========================================================================= */
window.Wallet = (() => {
  const FREE_EPS = 10;     // capítulos 1 a 10: gratis
  const EP_COST = 20;      // monedas por capítulo desde el 11
  const WELCOME = 40;      // regalo de bienvenida (2 capítulos)
  const AD_SECONDS = 15;   // duración del anuncio de prueba
  const KEY = 'reelflix-wallet';
  const DAILY = [10, 15, 20, 25, 30, 35, 50];   // premio diario según la racha (día 1 a 7+)
  const AD_COINS = 10;     // monedas por cada anuncio visto
  const AD_MAX = 5;        // anuncios con premio por día

  let w;
  try { w = JSON.parse(localStorage.getItem(KEY)); } catch {}
  if (!w || typeof w !== 'object' || typeof w.coins !== 'number') {
    w = {v:1, coins:WELCOME, unlocked:{}, history:[{at:Date.now(), d:WELCOME, why:'Regalo de bienvenida'}]};
    save();
  }
  w.unlocked = w.unlocked || {}; w.history = w.history || [];
  w.daily = w.daily || {last:'', streak:0};
  w.ads = w.ads || {day:'', n:0};

  function save(){ try { localStorage.setItem(KEY, JSON.stringify(w)); } catch {} }
  function log(d, why){ w.history.unshift({at:Date.now(), d, why}); w.history = w.history.slice(0, 30); }
  const changed = () => { save(); document.dispatchEvent(new CustomEvent('wallet')); };

  /* ---- Reglas ---- */
  const gated = serie => !!(serie && serie.own);                       // solo series propias/licenciadas
  const isFree = ep => !ep || !(ep.n > FREE_EPS);                      // is_free: capítulos 1–10
  const isUnlocked = ep => !!(ep && w.unlocked[ep.id]);
  const canWatch = (serie, ep) => !gated(serie) || isFree(ep) || isUnlocked(ep);

  const stat = e => { try { window.ReelflixStat && window.ReelflixStat(e); } catch {} };
  /* ---- Movimientos ---- */
  function spend(serie, ep){
    if (canWatch(serie, ep)) return true;
    if (w.coins < EP_COST) return false;
    w.coins -= EP_COST;
    w.unlocked[ep.id] = {at:Date.now(), via:'coins'};
    log(-EP_COST, `${serie.name} · cap. ${ep.n}`);
    stat('desbloqueo');
    changed(); return true;
  }
  function grantByAd(serie, ep){
    if (!ep || isUnlocked(ep)) return;
    w.unlocked[ep.id] = {at:Date.now(), via:'ad'};
    log(0, `${serie.name} · cap. ${ep.n} (anuncio)`);
    stat('anuncio');
    changed();
  }
  /* ---- Premio diario (racha) y anuncios con monedas ---- */
  const dayKey = (d = new Date()) => d.toLocaleDateString('sv');            // AAAA-MM-DD, hora del teléfono
  const yesterday = () => { const d = new Date(); d.setDate(d.getDate() - 1); return dayKey(d); };
  function dailyStatus(){
    const today = dayKey(), done = w.daily.last === today;
    const streak = done ? w.daily.streak : (w.daily.last === yesterday() ? w.daily.streak + 1 : 1);
    return {available:!done, day:streak, amount:DAILY[Math.min(streak, DAILY.length) - 1],
            tomorrow:DAILY[Math.min(streak + 1, DAILY.length) - 1]};
  }
  function claimDaily(){
    const st = dailyStatus(); if (!st.available) return 0;
    w.daily = {last:dayKey(), streak:st.day};
    earn(st.amount, `Premio diario · día ${st.day}`);
    return st.amount;
  }
  function adsLeft(){ return w.ads.day === dayKey() ? Math.max(0, AD_MAX - w.ads.n) : AD_MAX; }
  function earnByAd(done){
    if (!adsLeft()) return;
    api.showAd(() => {
      if (!adsLeft()) return;
      if (w.ads.day !== dayKey()) w.ads = {day:dayKey(), n:0};
      w.ads.n++;
      stat('anuncio');
      earn(AD_COINS, 'Anuncio visto');
      done && done(AD_COINS);
    });
  }
  function dailyBtn(cls){
    const d = dailyStatus();
    return d.available
      ? `<button type="button" class="btn p ${cls}" data-wdaily>🎁 Reclamar premio diario +${d.amount}</button>`
      : `<button type="button" class="btn b ${cls}" disabled>🎁 Mañana: +${d.tomorrow} (racha de ${d.day} día${d.day > 1 ? 's' : ''})</button>`;
  }
  function adBtn(cls){
    const n = adsLeft();
    return n ? `<button type="button" class="btn b ${cls}" data-wad>📺 Ver anuncio: +${AD_COINS} monedas (quedan ${n})</button>`
             : `<button type="button" class="btn b ${cls}" disabled>📺 Anuncios de hoy agotados</button>`;
  }
  function toast(t){
    const el = document.createElement('div'); el.className = 'wtoast'; el.textContent = t;
    document.body.appendChild(el); setTimeout(() => el.remove(), 2600);
  }
  // Botones de ganar monedas en cualquier parte de la app
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-wdaily], [data-wad]'); if (!b || b.disabled) return;
    e.stopPropagation();
    if (b.hasAttribute('data-wdaily')) { const n = claimDaily(); if (n) toast(`🎁 +${n} monedas. ¡Vuelve mañana por más!`); }
    else earnByAd(n => toast(`📺 +${n} monedas`));
  }, true);
  // Mantiene al día los saldos que se muestran
  document.addEventListener('wallet', () => {
    for (const el of document.querySelectorAll('.wcoins')) el.textContent = w.coins;
    for (const el of document.querySelectorAll('.wearn.mini')) el.innerHTML = dailyBtn('sm') + adBtn('sm');
  });

  function earn(n, why){ n = Math.floor(n); if (!(n > 0)) return; w.coins += n; log(n, why); changed(); }

  /* ---- Anuncio: de prueba por ahora. Para uno real, reemplaza Wallet.adProvider
          o expón window.ReelflixAds.showRewarded() desde el APK. ---- */
  function testAd(onReward, onCancel){
    const m = document.createElement('div');
    m.className = 'admodal';
    m.innerHTML = `<div class="adbox"><small>Anuncio de prueba</small><b>Aquí irá un anuncio</b>
      <div class="adbar"><i></i></div><p class="adt"></p>
      <button type="button" class="btn b sm adx">Cerrar sin el pase</button></div>`;
    document.body.appendChild(m);
    const t0 = Date.now(), bar = m.querySelector('.adbar i'), txt = m.querySelector('.adt'), x = m.querySelector('.adx');
    const tick = setInterval(() => {
      const s = Math.min(AD_SECONDS, (Date.now() - t0) / 1000);
      bar.style.width = (s / AD_SECONDS * 100) + '%';
      if (s >= AD_SECONDS) {
        clearInterval(tick); txt.textContent = '¡Listo! Ganaste el pase para este capítulo.';
        x.textContent = 'Ver el capítulo'; x.className = 'btn p sm adx';
        x.onclick = () => { m.remove(); onReward(); };
      } else txt.textContent = `Te faltan ${Math.ceil(AD_SECONDS - s)} s para ganar el pase`;
    }, 250);
    x.onclick = () => { clearInterval(tick); m.remove(); onCancel && onCancel(); };
  }
  const api = {
    FREE_EPS, EP_COST,
    get coins(){ return w.coins; },
    gated, isFree, isUnlocked, canWatch, spend, grantByAd, earn,
    dailyStatus, claimDaily, adsLeft, earnByAd,
    adProvider: null,
    showAd(onReward, onCancel){
      const native = window.ReelflixAds && window.ReelflixAds.showRewarded;
      if (api.adProvider) return api.adProvider(onReward, onCancel);
      if (native) return native(onReward, onCancel);
      testAd(onReward, onCancel);
    },
    /* ---- Paywall dentro del visor vertical ---- */
    paywallHTML(serie, ep){
      const enough = w.coins >= EP_COST;
      return `<div class="paywall"><div class="pwbox">
        <div class="pwlock">🔒</div>
        <b>Capítulo ${ep.n} bloqueado</b>
        <p>Los capítulos 1 al ${FREE_EPS} son gratis. Desbloquea este para seguir viendo ${esc(serie.name)}.</p>
        <button type="button" class="btn p" data-unlock ${enough ? '' : 'disabled'}>Desbloquear por ${EP_COST} monedas</button>
        <small class="pwbal">${enough ? `Tienes ${w.coins} monedas` : `Tienes ${w.coins} monedas · te faltan ${EP_COST - w.coins}`}</small>
        <button type="button" class="btn b" data-ad>Ver anuncio publicitario</button>
        ${dailyStatus().available ? dailyBtn('sm') : ''}
      </div></div>`;
    },
    /* ---- Tarjeta para Mi lista ---- */
    cardHTML(){
      const when = t => new Date(t).toLocaleDateString('es-CO', {day:'numeric', month:'short'});
      return `<h2>Monedas Reelflix</h2>
        <p class="coins">🪙 <b class="wcoins">${w.coins}</b> monedas · ${Object.keys(w.unlocked).length} capítulos desbloqueados</p>
        <div class="wearn">${dailyBtn('sm')}${adBtn('sm')}</div>
        <p>En las series REELFLIX los capítulos 1 al ${FREE_EPS} son gratis; los siguientes cuestan ${EP_COST} monedas o un anuncio.
        Reclama el premio diario todos los días seguidos y sube hasta ${DAILY[DAILY.length - 1]} monedas.</p>
        ${w.history.length ? `<ul class="hist">${w.history.slice(0, 8).map(h => `<li><span>${esc(h.why)}</span><em>${h.d > 0 ? '+' + h.d : h.d < 0 ? h.d : 'pase'} · ${when(h.at)}</em></li>`).join('')}</ul>` : ''}`;
    },
    /* ---- Respaldo ---- */
    dailyBtn, adBtn,
    export(){ return {coins:w.coins, unlocked:w.unlocked}; },
    import(o){
      if (!o || typeof o !== 'object') return;
      if (typeof o.coins === 'number' && o.coins >= 0 && o.coins > w.coins) { log(o.coins - w.coins, 'Recuperado del respaldo'); w.coins = Math.floor(o.coins); }
      if (o.unlocked && typeof o.unlocked === 'object') for (const [k, v] of Object.entries(o.unlocked)) if (!w.unlocked[k]) w.unlocked[k] = v;
      changed();
    }
  };
  function esc(s){ return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'})[c]); }
  return api;
})();
