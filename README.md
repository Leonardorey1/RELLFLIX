# REELFLIX — miniseries gratis

App gratuita y legal de miniseries y minidramas **en español**: catálogo de TMDB con dónde verlas
gratis en Colombia, capítulos de YouTube y Facebook dentro del propio reproductor de REELFLIX,
películas, minidramas verticales y un visor para Tubi, Pluto TV, ViX, RTVC Play, Plex y Canela.TV.

- Web: https://leonardorey1.github.io/RELLFLIX/
- **Forma recomendada de instalar:** abrir la web en Chrome (Android) o Safari (iPhone) y tocar **📲 Instalar**.
  Se actualiza sola y no pide permisos raros. Para invitar a alguien: botón **📤 Compartir REELFLIX** en *Mi lista*
  o el QR `web/reelflix-qr.png` (abre `?instalar`, que muestra la invitación a instalar).
- APK para Android (opcional): sección **Releases → REELFLIX (APK) → Reelflix.apk**

## Carpetas

- `web/` — la app (lo que ves). **Para actualizar la app, cambia estos archivos.**
- `android/` — el APK: un "marco" que abre la web. Casi nunca hay que tocarlo.
- `.github/workflows/publicar.yml` — en cada cambio publica la web en GitHub Pages
  y, si cambió `android/`, compila un APK nuevo y lo deja en *Releases*. Si GitHub falla al publicar, reintenta solo.

## Actualizar

Edita cualquier archivo de `web/` (ícono del lápiz en GitHub) y guarda. En 1–2 minutos
todos los teléfonos ven la versión nueva al abrir la app. No hay que reinstalar nada.

Al publicar una versión nueva, sube el número en `index.html` ("versión web N" y `?v=N`)
y en `APP_V` de `web/app.js`. La app instalada revisa la versión al abrirse y al volver
a primer plano, y muestra **"Hay una versión nueva · Actualizar"**. También se puede
revisar a mano en *Mi lista → ⚙️ Ajustes → Buscar actualización*.

## Nota sobre la firma

El APK se firma con una clave de prueba que GitHub genera en cada compilación. Si cambias
`android/` y sale un APK nuevo, Android pedirá desinstalar el anterior antes de instalarlo
(se perdería "Mi lista"). Como el APK casi nunca cambia, no suele importar.

## Monedas y series propias

- `web/wallet.js` — billetera de **Monedas Reelflix** guardada en el teléfono (`reelflix-wallet`).
  Reglas al inicio del archivo: capítulos 1–10 gratis, 20 monedas por capítulo desde el 11,
  40 monedas de bienvenida. Se ganan monedas con el premio diario (racha de 10 a 50) y con anuncios
  (10 monedas, máximo 5 al día). El pase de un capítulo también se gana viendo un anuncio (por ahora de prueba).
- `web/propias.js` — series **propias o licenciadas** (videos .mp4). Son las únicas que se bloquean;
  los minidramas de YouTube siempre son gratis, como exigen las reglas de YouTube.
- Las monedas se guardan en el respaldo de *Mi lista*.

## Servidor intermedio (para que nadie tenga que pegar claves)

`servidor/reelflix-servidor.js` es un Worker de Cloudflare (gratis) que guarda las claves de TMDB y
YouTube como **variables secretas** (`TMDB_KEY`, `YT_KEY`) y responde a la app. Solo acepta pedidos
desde `leonardorey1.github.io`. Con un espacio KV llamado `CACHE` comparte resultados entre todos los
usuarios y gasta mucha menos cuota de YouTube. Su dirección se pone en `web/config.js`.

## Compartir y diagnóstico

- `web/reelflix-qr.png` — código QR que abre la app con la invitación a instalarla.
- `web/diagnostico.html` — revisa servidor, catálogo, YouTube y reproductor en el teléfono de quien lo abra.

## Contador de uso (anónimo)
La app suma en el servidor cuántas veces pasa cada cosa por día (hora de Colombia): personas que la
usaron (cada celular cuenta una vez al día), nuevas, instalaciones, llegadas por QR, videos vistos,
videos que fallaron, desbloqueos y anuncios. No envía nombres, correos, ubicación, identificadores ni qué se vio.

- Ver los números: https://leonardorey1.github.io/RELLFLIX/estadisticas.html
- Activarlo en Cloudflare: crear una base **D1** (*Almacenamiento y bases de datos → D1*), conectarla al
  Worker como enlace con el nombre **DB** y volver a pegar/implementar `servidor/reelflix-servidor.js`.
  La tabla se crea sola. `/estado` debe decir `"contador":true`.
- Opcional: una variable secreta **CLAVE_STATS** para que las estadísticas pidan clave.

## Series dobladas al español (anime y otras)

Las series cuyo idioma original no es el español (por ejemplo, One Piece) aparecen en
*Buscar → Otras series*. En su ficha, REELFLIX solo reproduce capítulos publicados por
**canales oficiales** y dice dónde está completa de forma legal ("Completa en").
La lista de canales está en `web/oficiales.js`: pon el nombre exacto del canal (o su
identificador UC…). Agrega solo canales oficiales.
En Inicio, la fila **"Anime gratis en español"** muestra las listas completas que esos
canales oficiales publican en YouTube con doblaje (3 capítulos o más). Si no hay, la fila no aparece.
La pestaña **Anime** reúne lo oficial gratis ("Gratis aquí"), anime gratis con anuncios en Colombia y los más populares, cada uno con su ficha y enlaces a donde está completo.

## Clásicos gratis (Internet Archive)

La fila **"Clásicos gratis"** de Inicio y su página (*Ver todo*) muestran películas, dibujos y
series de **dominio público en español** desde Internet Archive (archive.org). Se ven dentro de la
app, sin clave y sin límite diario. Solo se usan colecciones curadas de dominio público
(`feature_films`, `classic_tv`, `classic_cartoons`, `animationandcartoons`); nunca "Community Video".
