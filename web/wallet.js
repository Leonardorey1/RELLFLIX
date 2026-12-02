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

  let w;
  try { w = JSON.parse(localStorage.getItem(KEY)); } catch {}
  if (!w || typeof w !== 'object' || typeof w.coins !== 'number') {
    w = {v:1, coins:WELCOME, unlocked:{}, history:[{at:Date.now(), d:WELCOME, why:'Regalo de bienvenida'}]};
    save();
  }
  w.unlocked = w.unlocked || {}; w.history = w.history || [];

  function save(){ try { localStorage.setItem(KEY, JSON.stringify(w)); } catch {} }
  function log(d, why){ w.history.unshift({at:Date.now(), d, why}); w.history = w.history.slice(0, 30); }
  const changed = () => { save(); document.dispatchEvent(new CustomEvent('wallet')); };

  /* ---- Reglas ---- */
  const gated = serie => !!(serie && serie.own);                       // solo series propias/licenciadas
  const isFree = ep => !ep || !(ep.n > FREE_EPS);                      // is_free: capítulos 1–10
  const isUnlocked = ep => !!(ep && w.unlocked[ep.id]);
  const canWatch = (serie, ep) => !gated(serie) || isFree(ep) || isUnlocked(ep);

  /* ---- Movimientos ---- */
  function spend(serie, ep){
    if (canWatch(serie, ep)) return true;
    if (w.coins < EP_COST) return false;
    w.coins -= EP_COST;
    w.unlocked[ep.id] = {at:Date.now(), via:'coins'};
    log(-EP_COST, `${serie.name} · cap. ${ep.n}`);
    changed(); return true;
  }
  function grantByAd(serie, ep){
    if (!ep || isUnlocked(ep)) return;
    w.unlocked[ep.id] = {at:Date.now(), via:'ad'};
    log(0, `${serie.name} · cap. ${ep.n} (anuncio)`);
    changed();
  }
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
      </div></div>`;
    },
    /* ---- Tarjeta para Mi lista ---- */
    cardHTML(){
      const when = t => new Date(t).toLocaleDateString('es-CO', {day:'numeric', month:'short'});
      return `<h2>Monedas Reelflix</h2>
        <p class="coins">🪙 <b>${w.coins}</b> monedas · ${Object.keys(w.unlocked).length} capítulos desbloqueados</p>
        <p>En las series REELFLIX los capítulos 1 al ${FREE_EPS} son gratis; los siguientes cuestan ${EP_COST} monedas o un anuncio.</p>
        ${w.history.length ? `<ul class="hist">${w.history.slice(0, 8).map(h => `<li><span>${esc(h.why)}</span><em>${h.d > 0 ? '+' + h.d : h.d < 0 ? h.d : 'pase'} · ${when(h.at)}</em></li>`).join('')}</ul>` : ''}`;
    },
    /* ---- Respaldo ---- */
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
