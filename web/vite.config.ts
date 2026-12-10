import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // In local dev, forward API calls to the Express server (npm run dev:api).
  server: { proxy: { '/api': 'http://localhost:3000' } },
});
