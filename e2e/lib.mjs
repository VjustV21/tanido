import { mkdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import path from 'node:path';

const require = createRequire(import.meta.url);
/** Usa el Playwright del proyecto si existe; si no, el instalado globalmente. */
function playwright() {
  try {
    return require('playwright');
  } catch {
    return require(path.join(execSync('npm root -g').toString().trim(), 'playwright'));
  }
}
export const OUT = new URL('./out/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
/** `TANIDO_DIST` permite comparar con otra versión ya compilada. */
const DIST = process.env.TANIDO_DIST ?? new URL('../dist', import.meta.url).pathname;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg' };

/** Sirve dist/ y abre el juego. `query` por defecto expone window.tanido. */
export async function launch({ width = 1280, height = 720, query = '?prueba', scale = 1, live = false } = {}) {
  // Servidor estático mínimo en un puerto libre: varias pruebas pueden correr en paralelo.
  const server = createServer(async (req, res) => {
    const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const file = path.join(DIST, path.normalize(url === '/' ? '/index.html' : url));
    try {
      if (!file.startsWith(DIST)) throw new Error('fuera de dist');
      const body = await readFile(file);
      res.writeHead(200, { 'content-type': MIME[path.extname(file)] ?? 'application/octet-stream' }).end(body);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  let { port } = server.address();
  // Con `live`, las fuentes tal cual: deja importar en la página módulos que el juego aún no usa.
  let dev = null;
  if (live) {
    const { createServer: vite } = await import('vite');
    dev = await vite({ root: new URL('..', import.meta.url).pathname, logLevel: 'error', server: { port: 0, host: '127.0.0.1', hmr: false, watch: null } });
    await dev.listen();
    port = dev.httpServer.address().port;
  }
  const browser = await playwright().chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale });
  // Al cargar se hacen los retratos: con varias pruebas a la vez, dibujando por software, tarda.
  page.setDefaultTimeout(90000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && !m.text().includes('GPU stall') && errors.push(m.text()));
  await page.goto(`http://127.0.0.1:${port}/${query}`);
  if (query) await page.waitForFunction(() => window.tanido, null, { timeout: 90000 });
  const close = async () => {
    await browser.close();
    server.close();
    await dev?.close();
  };
  return { page, errors, close, shot: (n) => page.screenshot({ path: path.join(OUT, `${n}.png`) }) };
}

/** Modo manual: el tiempo lo marca la prueba, las teclas son reales. */
export async function manual(page) {
  await page.evaluate(() => {
    window.tanido.manual = true;
  });
}
export const advance = (page, n) => page.evaluate((k) => window.tanido.advance(k), n);
