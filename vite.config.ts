import { defineConfig } from 'vite';

const isStandalone = process.env.VITE_STANDALONE === '1';

export default defineConfig({
  base: './',
  build: {
    outDir: isStandalone ? 'dist_standalone' : 'dist',
    assetsDir: 'assets',
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 700,
    ...(isStandalone
      ? {}
      : {
          rollupOptions: {
            output: {
              manualChunks: {
                three: ['three']
              }
            }
          }
        })
  },
  server: {
    port: 5173,
    open: true
  }
});
