# REELFLIX — miniseries gratis

App que reúne plataformas gratuitas y legales de miniseries (Tubi, Pluto TV, ViX, Plex,
Canela.TV, RTVE Play, YouTube, Internet Archive). Los videos de YouTube e Internet Archive
se ven dentro de la app; las demás plataformas se abren en su app oficial.

- Web: https://leonardorey1.github.io/RELLFLIX/
- APK para Android: sección **Releases → REELFLIX (APK) → Reelflix.apk**

## Carpetas

- `web/` — la app (lo que ves). **Para actualizar la app, cambia estos archivos.**
- `android/` — el APK: un "marco" que abre la web. Casi nunca hay que tocarlo.
- `.github/workflows/publicar.yml` — en cada cambio publica la web en GitHub Pages
  y, si cambió `android/`, compila un APK nuevo y lo deja en *Releases*.

## Actualizar

Edita cualquier archivo de `web/` (ícono del lápiz en GitHub) y guarda. En 1–2 minutos
todos los teléfonos ven la versión nueva al abrir la app. No hay que reinstalar nada.

## Nota sobre la firma

El APK se firma con una clave de prueba que GitHub genera en cada compilación. Si cambias
`android/` y sale un APK nuevo, Android pedirá desinstalar el anterior antes de instalarlo
(se perdería "Mi lista"). Como el APK casi nunca cambia, no suele importar.
