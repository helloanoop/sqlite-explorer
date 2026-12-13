import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative asset URLs, so one build works below whatever path a server mounts it on.
  base: './',
  plugins: [react()],
  server: {
    // `npm run dev` talks to the API of the running CLI.
    proxy: {
      '/api': 'http://127.0.0.1:8018',
    },
  },
  test: {
    include: ['src/**/*.test.ts'],
  },
});
