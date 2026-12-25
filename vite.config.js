import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Vercel: root path
// GitHub Pages: /Word-Smart/ path
export default defineConfig({
  plugins: [react()],
  base: process.env.VERCEL ? '/' : '/Word-Smart/',
});
