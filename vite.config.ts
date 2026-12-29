import { readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';
import { viteSingleFile } from 'vite-plugin-singlefile';

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };

// `--mode single` genera un único HTML autocontenido en dist-single/ para compartir la build.
export default defineConfig(({ mode }) => ({
  base: './',
  // Los retratos guardados valen solo para la compilación que los hizo: los modelos pueden haber cambiado.
  define: { __TIRADA__: JSON.stringify(Date.now().toString(36)), __VERSION__: JSON.stringify(version) },
  plugins: mode === 'single' ? [viteSingleFile()] : [],
  // Son simulaciones enteras: con varias a la vez en un equipo modesto, la más larga pasa de 30 s.
  test: { testTimeout: 120000 },
  build: {
    target: 'es2022',
    outDir: mode === 'single' ? 'dist-single' : 'dist',
    chunkSizeWarningLimit: 4000,
  },
}));
