// Config for the S0 audit tools only. The site's own tests use vite.config.ts and never see these files.
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  test: {
    include: ['docs/audit/**/*.test.{ts,tsx}'],
  },
});
