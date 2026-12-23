import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Plugin } from 'vite'

const WORKER = 'sw.js'
// Alphabet absent de l'interface. « latin-ext » reste : le wolof s'écrit avec « ŋ ».
// Les deux derniers fichiers ne servent qu'à l'hébergeur.
const SKIPPED = /vietnamese|^_headers$|^404\.html$/

/** Compile le service worker et lui donne la liste exacte des fichiers de cette version. */
export function offline(): Plugin {
  let outDir = 'dist'
  return {
    name: 'touba-offline',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir)
    },
    buildStart() {
      this.emitFile({
        type: 'chunk',
        id: fileURLToPath(new URL('./src/offline/sw.ts', import.meta.url)),
        fileName: WORKER,
      })
    },
    closeBundle() {
      const assets = readdirSync(outDir, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile() && entry.name !== WORKER && !SKIPPED.test(entry.name))
        .map((entry) => join(entry.parentPath, entry.name))
        .map((file) => {
          const content = readFileSync(file)
          return {
            path: encodeURI(relative(outDir, file).split(sep).join('/')),
            hash: createHash('sha256').update(content).digest('hex').slice(0, 16),
            size: content.length,
          }
        })
        .sort((a, b) => (a.path < b.path ? -1 : 1))
      const worker = join(outDir, WORKER)
      const code = readFileSync(worker, 'utf8')
      if (!code.includes('__OFFLINE_ASSETS__')) throw new Error('Service worker : emplacement de la liste introuvable')
      if (/^\s*import\b/m.test(code)) throw new Error('Service worker : il doit tenir dans un seul fichier')
      writeFileSync(worker, code.replace('__OFFLINE_ASSETS__', () => JSON.stringify(assets)))
      const megabytes = assets.reduce((sum, { size }) => sum + size, 0) / 1e6
      console.log(`Hors ligne : ${assets.length} fichiers, ${megabytes.toFixed(1)} Mo`)
    },
  }
}
