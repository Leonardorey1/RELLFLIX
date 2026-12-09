/* =========================================================================
   REELFLIX · Series propias o licenciadas (las únicas que usan monedas)
   Para agregar una serie copia el bloque de ejemplo y cambia:
     key   → identificador único, sin espacios (ej. 'mi-serie')
     name  → nombre que se muestra
     thumb → portada vertical (URL de una imagen)
     eps   → capítulos en orden: {n: número, src: URL del video .mp4}
   Solo pon aquí videos que sean tuyos o que tengas permiso de cobrar.
   ========================================================================= */
window.REELFLIX_PROPIAS = [
  {
    key: 'own-demo',
    demo: true,   // solo se ve en modo prueba: abre la app con ?demo (y ?demo=0 para quitarlo)
    name: 'Serie de prueba REELFLIX',
    ch: 'Demostración de monedas',
    thumb: '',
    eps: Array.from({length: 15}, (_, i) => ({n: i + 1, src: 'media/demo.mp4'}))
  }
].map(s => ({
  ...s, own: true,
  eps: s.eps.map(e => ({...e, id: e.id || `${s.key}-${e.n}`, title: e.title || `${s.name} · Capítulo ${e.n}`, thumb: e.thumb || s.thumb || '', ch: s.ch || 'REELFLIX'}))
}));
