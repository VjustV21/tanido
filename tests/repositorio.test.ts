import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/** Lo que git tiene registrado bajo unas rutas; `null` si esto no es un repositorio (el código en un ZIP). */
const tracked = (...paths: string[]): string[] | null => {
  try {
    return execFileSync('git', ['ls-files', '--', ...paths], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).split('\n').filter(Boolean);
  } catch {
    return null;
  }
};

describe('repositorio', () => {
  it('lo generado está en .gitignore, y nada de ello se ha colado en git', () => {
    const made = ['e2e/out', 'dist', 'dist-single', 'descargas', 'node_modules'];
    const ignored = readFileSync('.gitignore', 'utf8').split('\n').map((l) => l.trim());
    for (const path of made) expect(ignored, `${path} en .gitignore`).toContain(path);
    // Ya pasó: un `git add` desde una copia sin .gitignore subió 440 MB de capturas.
    expect(tracked(...made) ?? []).toEqual([]);
  });
});
