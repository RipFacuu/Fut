import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [react()],
  // En producción se quitan los console.log de depuración
  esbuild: mode === 'production' ? { pure: ['console.log', 'console.debug'] } : {},
  optimizeDeps: {
    exclude: ['lucide-react'],
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: undefined,
      },
    },
    target: 'es2020',
    minify: 'esbuild',
  },
  define: {
    global: 'globalThis',
  },
}));
