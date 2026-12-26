// Builds the prototype from the app's own code: npm run demo. Only the database, sign in and server are
// swapped for made-up ones (see supabase.js and start.js), so it always matches the app.
import { readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const root = resolve(import.meta.dirname, '..'), out = resolve(root, 'dist-demo'), fake = resolve(import.meta.dirname, 'supabase.js')
export default defineConfig({
  root, base: './', build: { outDir: out, emptyOutDir: true, assetsInlineLimit: 0, chunkSizeWarningLimit: 2000 },
  plugins: [react(), {
    name: 'demo', enforce: 'pre',
    async resolveId(id, from) { if (!from) return; if (/(^|\/)supabase$/.test(id)) return fake; if (/(^|\/)supabaseConfig$/.test(id)) return resolve(import.meta.dirname, 'noConfig.js'); if (/(^|\/)readers$/.test(id)) return resolve(import.meta.dirname, 'readers.js') },
    transformIndexHtml: { order: 'pre', handler: (h) => h
      .replace('/src/main.jsx', '/demo/main.jsx').replace('<title>Plantain Butler</title>', '<title>Household Butler prototype</title>\n    <meta name="claude:search" content="Clickable prototype of Plantain Butler, a household money app, built from the app\'s own code with invented data: total balance, pots, wallets, bill calendar, payments to review, stock, shopping list, an AI butler and sign up.">')
      .replace(/\s*<link[^>]+(fonts\.g|manifest|\/icons\/|favicon)[^>]*>/g, '').replace(/\s*<script>\s*if \('serviceWorker'[\s\S]*?<\/script>/, '') },
    // One page with everything in it except the fonts
    closeBundle() {
      const f = resolve(out, 'index.html'), read = (p) => readFileSync(resolve(out, p), 'utf8')
      const h = read('index.html').replace(/<link rel="stylesheet"[^>]*href="\.\/(assets\/[^"]+)"[^>]*>/g, (_, p) => `<style>${read(p).replace(/url\((\.\.\/|\/)fonts\//g, 'url(fonts/')}</style>`)
      const js = (h.match(/src="\.\/(assets\/[^"]+\.js)"/) || [])[1]
      writeFileSync(f, h.replace(/\s*<script type="module"[^>]*><\/script>/, '').replace('</body>', () => `<script type="module">${read(js).replace(/<\/script/g, '<\\/script')}</script>\n</body>`))
      for (const n of readdirSync(out)) if (!['index.html', 'fonts'].includes(n)) rmSync(resolve(out, n), { recursive: true })
    },
  }],
})
