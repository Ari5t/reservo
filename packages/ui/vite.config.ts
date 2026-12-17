import { readdirSync, readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

const fontsDir = new URL('./src/fonts/', import.meta.url);

// Vite always inlines assets in library mode, which would put base64 fonts into styles.css.
// Rewrite the font URLs to `./fonts/` (left unresolved) and emit the woff2 files next to the stylesheet.
function bundledFonts(): Plugin {
  return {
    name: 'solune-bundled-fonts',
    apply: 'build',
    enforce: 'pre',
    transform(code, id) {
      if (!id.endsWith('tokens.css')) return null;
      return code.replaceAll("url('../fonts/", "url('./fonts/");
    },
    generateBundle() {
      for (const name of readdirSync(fontsDir).filter((f) => f.endsWith('.woff2'))) {
        this.emitFile({
          type: 'asset',
          fileName: `fonts/${name}`,
          source: readFileSync(new URL(name, fontsDir)),
        });
      }
    },
  };
}

export default defineConfig({
  plugins: [bundledFonts()],
  build: {
    lib: { entry: 'src/build-entry.ts', formats: ['es'], fileName: 'index', cssFileName: 'styles' },
    rollupOptions: {
      external: [
        'react',
        'react-dom',
        'react/jsx-runtime',
        'react-aria-components',
        '@internationalized/date',
      ],
    },
  },
});
