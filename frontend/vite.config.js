import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    strictPort: true,
    proxy: {
      '/api': 'http://localhost:5174',
      '/health': 'http://localhost:5174'
    }
  }
});

