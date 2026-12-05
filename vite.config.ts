import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// The React dashboard lives in ./web and builds to ./web/dist.
// The API server (src/server.ts) serves that build when it exists.
export default defineConfig({
  root: 'web',
  plugins: [react()],
  server: {
    port: 5173,
    // During "npm run dev" the browser talks to Vite, which forwards these to the API server.
    proxy: {
      '/api': 'http://127.0.0.1:4004',
      '/classic': 'http://127.0.0.1:4004',
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
});
