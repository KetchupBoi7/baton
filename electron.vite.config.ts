import { defineConfig } from 'electron-vite';

export default defineConfig({
  main: {
    build: { rollupOptions: { input: { index: 'src/main/index.ts' } } },
  },
  preload: {
    build: {
      // Preloads run sandboxed, so they must be single files with everything bundled in.
      externalizeDeps: false,
      rollupOptions: {
        input: { relay: 'src/preload/relay.ts', engine: 'src/preload/engine.ts' },
        output: { format: 'cjs', entryFileNames: '[name].js' },
      },
    },
  },
  renderer: {
    root: 'src/renderer',
    build: { rollupOptions: { input: 'src/renderer/index.html' } },
  },
});
