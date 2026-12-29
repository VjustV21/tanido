// `npm run empaquetar`: deja en descargas/ el juego listo para jugar sin internet ni instalar nada.
import { packager } from '@electron/packager';
import { strToU8, zipSync } from 'fflate';
import { execSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const at = (...p) => path.join(ROOT, ...p);
const OUT = at('descargas');
const { version } = JSON.parse(readFileSync(at('package.json'), 'utf8'));
/** Fija, para que dos compilaciones den lo mismo. Al subirla, repasa la versión mínima de Windows del LEEME. */
const ELECTRON = '45.8.2';
/** Idiomas de los diálogos de Chromium. El inglés es su respaldo y no puede faltar. */
const LOCALES = new Set(['es.pak', 'es-419.pak', 'en-US.pak']);

/** El juego en un solo archivo. Falla si algo quedara fuera de él. */
export function web() {
  execSync('npm run build:single', { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] });
  const extra = readdirSync(at('dist-single')).filter((f) => f !== 'index.html');
  const html = readFileSync(at('dist-single/index.html'), 'utf8');
  const outside = html.match(/<(?:script|link|img)\b[^>]*\b(?:src|href)="(?!data:)[^"]*"/g) ?? [];
  if (extra.length || outside.length) throw new Error(`El juego no cabe en un archivo: ${[...extra, ...outside].join(', ')}`);
  return at('dist-single/index.html');
}

/** La aplicación de escritorio para `platform`, en la carpeta que devuelve. Dentro solo van la ventana y el juego. */
export async function desktop(platform, html, tmp) {
  const dir = path.join(tmp, 'app');
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'tanido', productName: 'Tañido', version, main: 'main.cjs' }));
  for (const f of ['main.cjs', 'preload.cjs']) cpSync(at('escritorio', f), path.join(dir, f));
  cpSync(html, path.join(dir, 'index.html'));
  const [folder] = await packager({
    dir, out: path.join(tmp, 'salida'), name: 'Tanido', platform, arch: 'x64', electronVersion: ELECTRON, asar: true, overwrite: true, quiet: true,
    icon: at('escritorio/icono.ico'), appVersion: version, appCopyright: 'Tañido',
    win32metadata: { CompanyName: 'Tañido', FileDescription: 'Tañido', ProductName: 'Tañido', InternalName: 'Tanido', OriginalFilename: 'Tanido.exe' },
  });
  const locales = path.join(folder, 'locales');
  for (const f of readdirSync(locales)) if (!LOCALES.has(f)) rmSync(path.join(locales, f));
  return folder;
}

/** Los créditos y, detrás, el texto de cada licencia: es lo que piden para poder repartirlo. */
function credits() {
  const texts = [['Three.js', 'three'], ['Rapier', '@dimforge/rapier3d-compat'], ['Marcellus', '@fontsource/marcellus'], ['Alegreya Sans', '@fontsource/alegreya-sans']]
    .map(([name, pkg]) => `\n## Licencia de ${name}\n\n\`\`\`text\n${readFileSync(at('node_modules', pkg, 'LICENSE'), 'utf8').trim()}\n\`\`\`\n`);
  return readFileSync(at('CREDITS.md'), 'utf8') + texts.join('');
}
/** Para el Bloc de notas: con marca de UTF-8 y saltos de Windows. */
const note = (s) => strToU8(`\uFEFF${s.replace(/\r?\n/g, '\r\n')}`);
const readme = (which) => note(readFileSync(at(`escritorio/LEEME-${which}.txt`), 'utf8').replace('{version}', version));

function add(files, folder, as) {
  for (const f of readdirSync(folder, { withFileTypes: true })) {
    const [from, to] = [path.join(folder, f.name), `${as}/${f.name}`];
    if (f.isDirectory()) add(files, from, to);
    else files[to] = readFileSync(from);
  }
  return files;
}
function pack(name, files) {
  const zip = zipSync(files, { level: 9 });
  writeFileSync(path.join(OUT, name), zip);
  console.log(`${name.padEnd(20)} ${(zip.length / 1e6).toFixed(1)} MB`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const tmp = mkdtempSync(path.join(tmpdir(), 'tanido-'));
  try {
    console.log(`Tañido ${version}`);
    const html = web();
    if (!existsSync(OUT)) mkdirSync(OUT);
    const docs = { 'CREDITS.md': note(credits()) };
    pack('Tanido-Web.zip', { 'LEEME.txt': readme('web'), ...docs, 'index.html': readFileSync(html) });
    pack('Tanido-Windows.zip', add({ 'LEEME.txt': readme('windows'), ...docs }, await desktop('win32', html, tmp), 'Tanido'));
    console.log(`En ${OUT}`);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}
