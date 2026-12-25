import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { defineConfig } from 'vite';

// Frontend berdiri sendiri (decoupled): hanya berkomunikasi dengan backend lewat REST (VITE_API_URL)
// dan dengan Supabase untuk Auth + Realtime.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': path.resolve(import.meta.dirname, './src') } },
  server: { port: 5173 },
  build: {
    rolldownOptions: {
      output: {
        // Library besar dipisah agar bisa di-cache terpisah dan tidak membebani halaman awal
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom|react-router|scheduler)[\\/]/ },
            { name: 'supabase', test: /node_modules[\\/]@supabase[\\/]/ },
            { name: 'charts', test: /node_modules[\\/](recharts|d3-[a-z-]+|victory-vendor|es-toolkit)[\\/]/ },
            { name: 'map', test: /node_modules[\\/]leaflet[\\/]/ },
          ],
        },
      },
    },
  },
});
