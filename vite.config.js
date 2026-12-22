import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 3017,
    proxy: {
      '/api': {
        target: 'http://localhost:3092',
        changeOrigin: true,
      },
    },
  },
  build: {
    // TV/low-spec: pecah vendor agar cache + muat awal lebih ringan.
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-react': ['react', 'react-dom'],
          'vendor-charts': ['recharts'],
          'vendor-query': ['@tanstack/react-query', 'axios'],
        },
      },
    },
  },
});
