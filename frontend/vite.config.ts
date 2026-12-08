/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const apiPort = process.env.ACCOUNTABLE_API_PORT ?? '8000'

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss()],
  // The end-to-end tests run in their own mode with their own cache, so they can run while the app is open.
  cacheDir: mode === 'e2e' ? 'node_modules/.vite-e2e' : 'node_modules/.vite',
  server: {
    port: 5173,
    proxy: {
      '/api': `http://127.0.0.1:${apiPort}`,
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    // A stray test.only would quietly skip every other test, so it fails the run instead.
    allowOnly: false,
    // Other CSS is skipped; the token tests read styles.css as text.
    css: { include: /styles\.css/ },
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.test.{ts,tsx}', 'src/test/**', 'src/**/*.d.ts'],
      reporter: ['text-summary', 'text'],
      thresholds: { lines: 80, statements: 80, functions: 80, branches: 80 },
    },
  },
}))
