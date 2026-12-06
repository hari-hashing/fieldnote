import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { createReadStream, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(here, '..')

// Dev only: serve the repo's live data/ (and the legacy assets/ folder, for
// favicon.svg and styles.css) straight from disk, so `npm run dev` sees the
// same JSON the daily CI job commits. Production gets these from
// scripts/build_site.py; nothing under data/ is ever bundled.
const MIME: Record<string, string> = {
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.css': 'text/css; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
}
function serveRepoFiles(prefixes: string[]): Plugin {
  return {
    name: 'fieldnote-serve-repo-files',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = decodeURIComponent((req.url ?? '').split('?')[0])
        const prefix = prefixes.find((p) => url.startsWith(`/${p}/`))
        if (!prefix) return next()
        const file = path.resolve(repoRoot, '.' + url)
        if (!file.startsWith(path.join(repoRoot, prefix) + path.sep)) return next()
        try {
          if (!statSync(file).isFile()) return next()
        } catch {
          return next()
        }
        res.setHeader('Content-Type', MIME[path.extname(file)] ?? 'application/octet-stream')
        res.setHeader('Cache-Control', 'no-store')
        createReadStream(file).pipe(res)
      })
    },
  }
}

export default defineConfig({
  // The site is served from https://hari-hashing.github.io/fieldnote/
  base: './',
  plugins: [react(), tailwindcss(), serveRepoFiles(['data', 'assets'])],
  resolve: {
    alias: { '@': path.resolve(here, 'src') },
  },
  // No public/ folder: data/ must never be copied into the bundle.
  publicDir: false,
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    // Hashed bundles go in app/, so they can never collide with the repo's
    // assets/ folder (paper pages depend on assets/styles.css).
    assetsDir: 'app',
  },
})
