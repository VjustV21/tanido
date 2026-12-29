# Tañido

Juego de acción 3D en el navegador: cinco personajes con dos armas cada uno, combos aéreos, esquiva, parada y
jefes. Hecho con TypeScript, Three.js y Rapier. Se juega con teclado y ratón o con mando.

## Instalar

Hace falta [Node.js](https://nodejs.org) 22.12 o posterior.

```bash
npm ci
```

## Ejecutar

```bash
npm run dev
```

Abre la dirección que aparece en pantalla (normalmente `http://localhost:5173`). F1 abre el panel de pruebas.

## Probar

```bash
npm test
```

Simula combates y partidas enteras sin navegador; tarda unos minutos. Para probarlo también en un navegador
de verdad hace falta Playwright, que no viene con el proyecto:

```bash
npm install --no-save playwright && npx playwright install chromium
```

```bash
npm run build && npm run e2e -- selector partidaIna
```

Sin nombres detrás, `npm run e2e` ejecuta todos los casos y tarda bastante más.

## Publicar

```bash
npm run build
```

Deja el juego en `dist/`. Es una web estática: sube esa carpeta a cualquier alojamiento (GitHub Pages, Netlify,
itch.io…). Para verla antes en tu ordenador:

```bash
npm run preview
```

```bash
npm run build:single
```

Genera el juego entero en un solo archivo, `dist-single/index.html`, fácil de compartir.

## Descargar para jugar sin internet

```bash
npm run empaquetar
```

Deja en `descargas/` dos ZIP: `Tanido-Web.zip` (un `index.html` que se abre con doble clic) y `Tanido-Windows.zip`
(aplicación portátil de 64 bits). La primera vez baja Electron, unos 160 MB. El número de versión que sale en el
menú es el de `package.json`: para subirlo, `npm version patch --no-git-tag-version` y empaqueta otra vez.

## Más información

- `CLAUDE.md`: arquitectura, convenciones y decisiones.
- `FASE4.md` y `docs/PLAN.md`: lo hecho y lo que falta.
- `CREDITS.md`: créditos y licencias de terceros.
