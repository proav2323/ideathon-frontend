import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const BACKEND = 'https://ideathon-backend-7gbf.onrender.com';

// In development the browser talks to /api-proxy and Vite forwards it to the
// backend. This avoids CORS problems on localhost. For a deployed build set
// VITE_API_URL to the backend URL (and allow that origin on the backend).
const proxy = {
  '/api-proxy': {
    target: BACKEND,
    changeOrigin: true,
    rewrite: (p) => p.replace(/^\/api-proxy/, ''),
  },
};

export default defineConfig({
  plugins: [react()],
  server: { host: '127.0.0.1', port: 5173, proxy },
  preview: { host: '127.0.0.1', port: 4173, proxy },
});
