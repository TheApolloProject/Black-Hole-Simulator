import path from 'path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(() => ({
  server: {
    port: 3000,
    host: '0.0.0.0',
  },
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
    },
  },
  build: {
    target: 'es2022',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/react') || id.includes('node_modules/react-dom')) {
            return 'react-vendor';
          }
          if (id.includes('node_modules/three')) {
            return 'three-vendor';
          }
          if (id.includes('node_modules/lucide-react')) {
            return 'icons-vendor';
          }
          if (
            id.includes('/utils/milkyWayCatalog') ||
            id.includes('/utils/scientificGalaxiesCatalog') ||
            id.includes('/utils/nebulaCatalog') ||
            id.includes('/utils/constellationCatalog') ||
            id.includes('/utils/cosmicPhenomenaCatalog')
          ) {
            return 'observatory-catalogs';
          }
        },
      },
    },
  },
}));
