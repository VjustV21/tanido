import { defineConfig } from 'vitest/config';
import { viteSingleFile } from 'vite-plugin-singlefile';

// `--mode single` genera un único HTML autocontenido en dist-single/ para compartir la build.
export default defineConfig(({ mode }) => ({
  base: './',
  // Los retratos guardados valen solo para la compilación que los hizo: los modelos pueden haber cambiado.
  define: { __TIRADA__: JSON.stringify(Date.now().toString(36)) },
  plugins: mode === 'single' ? [viteSingleFile()] : [],
  // Son simulaciones enteras: con varias a la vez en un equipo modesto, la más larga pasa de 30 s.
  test: { testTimeout: 120000 },
  build: {
    target: 'es2022',
    outDir: mode === 'single' ? 'dist-single' : 'dist',
    chunkSizeWarningLimit: 4000,
  },
}));
