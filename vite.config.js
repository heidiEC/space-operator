import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: '/space-game/', // Replace 'space-game' with your actual repository name
  server: {
    port: 3000,
    open: true
  }
});
