import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Frontend berdiri sendiri (decoupled): hanya berkomunikasi dengan backend lewat REST (VITE_API_URL)
// dan dengan Supabase untuk Auth + Realtime.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { port: 5173 },
});
