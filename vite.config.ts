import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vite'

const here = path.dirname(fileURLToPath(import.meta.url))
const appDir = path.join(here, 'app')
const publicDir = path.join(appDir, 'public')

function listFiles(dir: string, base = dir): string[] {
  if (!fs.existsSync(dir)) return []
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const full = path.join(dir, d.name)
    return d.isDirectory() ? listFiles(full, base) : ['/' + path.relative(base, full).split(path.sep).join('/')]
  })
}

/**
 * Emits dist/app/sw.js from app/sw.js with the precache list (every emitted asset plus the
 * public files) and a version derived from it, so a new build replaces the old cache.
 */
function serviceWorker(): Plugin {
  return {
    name: 'ghost-pager-sw',
    apply: 'build',
    generateBundle(_options, bundle) {
      const emitted = Object.keys(bundle)
        .filter((f) => !f.endsWith('.map') && f !== 'sw.js')
        .map((f) => '/' + f)
      const pub = listFiles(publicDir).filter((f) => !f.endsWith('.txt') && f !== '/sw.js')
      const urls = [...new Set(['/', ...emitted, ...pub])].sort()
      const version = createHash('sha256')
        .update(urls.join('\n'))
        .update(pub.map((f) => String(fs.statSync(path.join(publicDir, f)).size)).join(','))
        .digest('hex')
        .slice(0, 12)
      const source = fs
        .readFileSync(path.join(appDir, 'sw.js'), 'utf8')
        .replace('self.__PRECACHE__', JSON.stringify(urls))
        .replace('self.__VERSION__', JSON.stringify(version))
      this.emitFile({ type: 'asset', fileName: 'sw.js', source })
    },
  }
}

export default defineConfig({
  root: appDir,
  publicDir,
  plugins: [serviceWorker()],
  build: {
    outDir: path.join(here, 'dist', 'app'),
    emptyOutDir: true,
    sourcemap: false,
    target: 'es2022',
    assetsInlineLimit: 0,
  },
  server: {
    port: 5173,
    proxy: {
      '/api': { target: 'http://localhost:8080', changeOrigin: true },
      '/ws': { target: 'ws://localhost:8080', ws: true },
      '/healthz': { target: 'http://localhost:8080' },
    },
  },
})
