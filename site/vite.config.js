import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Served from https://ketchupboi7.github.io/baton/
export default defineConfig({
  base: '/baton/',
  plugins: [react()],
});
