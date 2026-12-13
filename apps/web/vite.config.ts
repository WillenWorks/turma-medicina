import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'

/** Carimba o sw.js com a versão do build: arquivo diferente a cada deploy = o navegador oferece "Atualizar". */
function serviceWorkerVersion(): Plugin {
  let outDir = 'dist'
  return {
    name: 'turma-sw-version',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir)
    },
    closeBundle() {
      const file = resolve(outDir, 'sw.js')
      const id = (process.env.BUILD_ID || process.env.VERCEL_GIT_COMMIT_SHA || '').slice(0, 12) || Date.now().toString(36)
      writeFileSync(file, readFileSync(file, 'utf8').replaceAll('__BUILD_ID__', id))
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), serviceWorkerVersion()],
  envDir: '../..',
  server: { port: 5173, strictPort: true },
  // Testar o build de produção (service worker) localmente: `npm run build && npx vite preview`.
  preview: { port: 4173, strictPort: true, proxy: { '/api': { target: 'http://localhost:3333', rewrite: (p) => p.replace(/^\/api/, '') } } },
  build: {
    // Bibliotecas em chunk próprio: mudam pouco e ficam em cache entre deploys.
    rolldownOptions: { output: { codeSplitting: { groups: [{ name: 'vendor', test: /node_modules/ }] } } },
    chunkSizeWarningLimit: 600,
  },
  test: { environment: 'jsdom', include: ['src/**/*.test.{ts,tsx}'], setupFiles: ['src/test/setup.ts'] },
})
