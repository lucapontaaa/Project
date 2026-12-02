import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';

// Served from https://<user>.github.io/SDC-beam-solver/ on GitHub Pages.
export default defineConfig({
  base: '/SDC-beam-solver/',
  plugins: [preact()],
  test: {
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
  },
});
