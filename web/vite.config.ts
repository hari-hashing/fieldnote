import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { execFile } from 'node:child_process'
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

// Dev only: data/landing.json doesn't exist on disk; production builds it with
// scripts/build_site.py. Serve the same JSON by running that script's
// landing_data() (`build_site.py --landing-json`), so there is one source of truth.
// Set FIELDNOTE_PYTHON (e.g. "py -3" or a full path) if auto-detection picks the wrong one.
const PYTHON_CANDIDATES: string[][] = process.env.FIELDNOTE_PYTHON
  ? [process.env.FIELDNOTE_PYTHON.split(' ')]
  : process.platform === 'win32'
    ? [['py', '-3'], ['python3'], ['python']]
    : [['python3'], ['python']]
function runLandingJson(): Promise<Buffer> {
  const script = path.join(repoRoot, 'scripts', 'build_site.py')
  const errors: string[] = []
  const attempt = (i: number): Promise<Buffer> =>
    i >= PYTHON_CANDIDATES.length
      ? Promise.reject(new Error(`no working Python for build_site.py --landing-json:\n${errors.join('\n')}`))
      : new Promise<Buffer>((resolve, reject) => {
          const [cmd, ...args] = PYTHON_CANDIDATES[i]
          execFile(cmd, [...args, script, '--landing-json'], { cwd: repoRoot, encoding: 'buffer', maxBuffer: 16 << 20, windowsHide: true },
            (err, stdout, stderr) => {
              if (!err && stdout.length) return resolve(stdout)
              errors.push(`${PYTHON_CANDIDATES[i].join(' ')}: ${err?.message ?? ''} ${stderr.toString().trim()}`.trim())
              reject(err)
            })
        }).catch(() => attempt(i + 1))
  return attempt(0)
}
function serveLandingJson(): Plugin {
  return {
    name: 'fieldnote-serve-landing-json',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if ((req.url ?? '').split('?')[0] !== '/data/landing.json') return next()
        runLandingJson().then(
          (body) => {
            res.setHeader('Content-Type', MIME['.json'])
            res.setHeader('Cache-Control', 'no-store')
            res.end(body)
          },
          (err: Error) => {
            server.config.logger.error(err.message)
            res.statusCode = 500
            res.setHeader('Content-Type', 'text/plain; charset=utf-8')
            res.end(err.message)
          },
        )
      })
    },
  }
}

export default defineConfig({
  // The site is served from https://hari-hashing.github.io/fieldnote/
  base: './',
  plugins: [react(), tailwindcss(), serveLandingJson(), serveRepoFiles(['data', 'assets'])],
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
