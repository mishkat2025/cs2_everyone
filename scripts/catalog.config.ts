// Config for `npm run catalog` only. The site's own tests use vite.config.ts and never see scripts/.
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  test: {
    include: ['scripts/build-catalog.test.tsx'],
  },
});
