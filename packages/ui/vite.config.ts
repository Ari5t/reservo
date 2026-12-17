import { defineConfig } from 'vite';

export default defineConfig({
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
