import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const api = `127.0.0.1:${process.env.API_PORT ?? 4000}`

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: Number(process.env.WEB_PORT ?? 5173),
    strictPort: true,
    proxy: {
      '/api': `http://${api}`,
      // Keeps the browser's Host, so the provider's URLs point back through this proxy.
      '/oidc': { target: `http://${api}`, changeOrigin: false },
      '/ws': { target: `ws://${api}`, ws: true },
    },
  },
  test: { include: ['src/**/*.test.{ts,tsx}'], environment: 'jsdom', setupFiles: './src/test/setup.ts' },
})
