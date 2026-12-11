# Cómo generar los capítulos con Higgsfield

## Antes de empezar
- Hay que tener conectado en Claude el **conector completo de Higgsfield** (el actual solo consulta, no genera):
  https://higgsfield.ai/mcp?tab=claude. Después de conectarlo se abre una sesión nueva.
- **Créditos:** la cuenta tiene hoy 10 créditos (plan gratis). La temporada completa son 20 capítulos × 6 tomas = 120
  tomas de ~13 s. Antes de comprar un plan, genera **una sola toma** en borrador y mira cuántos créditos gastó. Con eso
  se calcula el total: (créditos por toma) × 120, más un 30 % de margen para repetir tomas.
- Todo lo que se genera gasta créditos, incluso si sale mal. Por eso: **borrador primero, final después**.

## Paso 1 · Hojas de personaje (una vez por serie)
Modelo **Seedream 5.5**, formato 9:16, 2k. Por cada personaje de `personajes.md`:
```
Character sheet of <DESCRIPCIÓN EN INGLÉS DEL PERSONAJE>: front view, three-quarter view and side view,
full body and close-up of the face, neutral grey background, consistent lighting, photorealistic.
```
Se guardan como `personajes/VAL.png`, `MAT.png`, etc. Revisa que las caras te gusten: todo lo demás depende de esto.

## Paso 2 · Tomas en borrador
Modelo **Seedance 2.5**:
- `mode: omni_reference`
- `image_references`: las hojas de los personajes que salen en la toma (máximo 3)
- `aspect_ratio: 9:16`
- `duration`: la de la toma (de 12 a 15 s)
- `generate_audio: true` (voces y sonido en español)
- `resolution: 480p` (borrador, más barato)

El prompt de cada toma se copia tal cual del guion (el bloque en inglés).
Si una toma sale mal (cara distinta, voz en otro idioma, manos raras), se repite solo esa.

## Paso 3 · Versión final
Cuando las 6 tomas de un capítulo se vean bien, se finaliza cada borrador con `draft_job_id`, que lo saca en 1080p
sin volver a generar la historia.

## Paso 4 · Unir y subir a REELFLIX
1. Las 6 tomas se unen en un solo video por capítulo: `cap-01.mp4` … (esto lo hago yo con ffmpeg).
2. Se agrega un subtítulo pequeño en español y el texto "Continuará…" al final.
3. Los videos van en `web/media/la-heredera-del-cafetal/` (máximo ~40 MB por capítulo).
4. Agrego la serie a `web/propias.js`:
```js
{
  key: 'heredera-cafetal',
  name: 'La heredera del cafetal',
  ch: 'Original REELFLIX',
  thumb: 'media/la-heredera-del-cafetal/portada.jpg',
  eps: [
    {n: 1, src: 'media/la-heredera-del-cafetal/cap-01.mp4', title: 'El dije'},
    // …
  ]
}
```
Con eso aparece en Minidramas → "Series REELFLIX", con los capítulos 1 al 10 gratis y desde el 11 con monedas o un anuncio.

## Portada
Modelo **Seedream 5.5**, 9:16, con las referencias VAL y REG:
```
Movie poster, vertical 9:16: VAL in the foreground in a coffee plantation at golden hour, holding half of a silver
coffee-bean pendant; behind her, REG's cold face in shadow; title text "La heredera del cafetal" in elegant gold letters.
```
