# Créditos y licencias

## Creado para este proyecto

Modelos, animaciones, escenario, partículas, interfaz, textos, efectos de sonido y música son
originales y se generan por código en `src/`. Las frases del saxofón de Yugen también son propias
(`src/audio/phrases.ts`); lo único grabado por otros es el timbre de sus ocho notas.

## Muestras de audio

| Recurso | Uso | Licencia | Origen |
| --- | --- | --- | --- |
| Versilian Community Sample Library (VCSL), de Versilian Studios LLC: `Tenor Saxophone/Non-Vibrato`, ocho notas | Timbre de Vigilia. Recortadas y pasadas a MP3 en `src/audio/sax/` (el nombre es la nota MIDI) | CC0 1.0 | https://github.com/sgossner/VCSL |

## Dependencias incluidas en el juego

| Recurso | Uso | Licencia | Origen |
| --- | --- | --- | --- |
| Three.js | Dibujo 3D, resplandor | MIT | https://github.com/mrdoob/three.js |
| Rapier (`@dimforge/rapier3d-compat`) | Física y colisiones | Apache-2.0 | https://github.com/dimforge/rapier.js |
| Marcellus, de Astigmatic (vía `@fontsource/marcellus`) | Tipografía de títulos | SIL OFL 1.1 | https://fontsource.org/fonts/marcellus |
| Alegreya Sans, de Juan Pablo del Peral / Huerta Tipográfica (vía `@fontsource/alegreya-sans`) | Tipografía de texto | SIL OFL 1.1 | https://fontsource.org/fonts/alegreya-sans |

## Solo en la versión de Windows

| Recurso | Uso | Licencia | Origen |
| --- | --- | --- | --- |
| Electron | Ventana de escritorio | MIT, en `Tanido/LICENSE` | https://github.com/electron/electron |
| Chromium, Node.js, FFmpeg y lo que llevan dentro | Motor de Electron | Varias, en `Tanido/LICENSES.chromium.html` | https://www.chromium.org |

Herramientas de desarrollo (no se distribuyen): TypeScript, Vite, vite-plugin-singlefile, Vitest, Playwright, @electron/packager y fflate.
