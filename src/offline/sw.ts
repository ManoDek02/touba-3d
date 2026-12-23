/// <reference lib="webworker" />
import { sliceResponse } from './byteRange'
import type { FromWorker, ToWorker } from './messages'

declare const self: ServiceWorkerGlobalScope

/** Fichiers de cette version, avec leur empreinte et leur taille. Rempli par vite-offline.ts. */
interface Asset {
  path: string
  hash: string
  size: number
}
const ASSETS: Asset[] = JSON.parse('__OFFLINE_ASSETS__')

const CACHE = 'touba3d'
const PARALLEL = 4
const ATTEMPTS = 3
const INDEX = 'index.html'

const urlOf = (path: string) => new URL(path, self.registration.scope).href
/** Un fichier inchangé garde la même clé d'une version à l'autre : inutile de le retélécharger. */
const keyOf = ({ path, hash }: Asset) => `${urlOf(path)}?v=${hash}`
const byUrl = new Map(ASSETS.map((asset) => [decodeURI(urlOf(asset.path)), asset]))

async function tell(message: FromWorker) {
  const pages = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
  for (const page of pages) page.postMessage(message)
}

/**
 * Sur un wifi public, une page de connexion peut répondre à la place du vrai
 * fichier. On vérifie donc chaque contenu avant de le garder pour de bon.
 */
async function isGenuine(asset: Asset, content: ArrayBuffer): Promise<boolean> {
  // Certains hébergeurs retouchent le HTML : on y cherche seulement notre application.
  if (asset.path === INDEX) return new TextDecoder().decode(content).includes('id="root"')
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', content))
  const hex = Array.from(digest.subarray(0, 8), (byte) => byte.toString(16).padStart(2, '0')).join('')
  return hex === asset.hash
}

async function download(cache: Cache, asset: Asset) {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(urlOf(asset.path), { cache: attempt === 1 ? 'default' : 'reload' })
      const content = await response.arrayBuffer()
      if (!response.ok || !(await isGenuine(asset, content))) throw new Error(`Réponse inattendue : ${asset.path}`)
      const type = response.headers.get('Content-Type') ?? 'application/octet-stream'
      await cache.put(keyOf(asset), new Response(content, { headers: { 'Content-Type': type } }))
      return
    } catch (error) {
      if (attempt === ATTEMPTS) throw error
      await new Promise((resolve) => setTimeout(resolve, 1500 * attempt))
    }
  }
}

/** Télécharge ce qui manque. Ce qui est déjà gardé l'est définitivement : une coupure ne fait rien perdre. */
async function complete() {
  const cache = await caches.open(CACHE)
  const kept = new Set((await cache.keys()).map((request) => request.url))
  const missing = ASSETS.filter((asset) => !kept.has(new URL(keyOf(asset)).href))
  const total = missing.reduce((sum, { size }) => sum + size, 0)
  let done = 0
  const queue = [...missing]
  const failures: unknown[] = []
  await Promise.all(
    Array.from({ length: PARALLEL }, async () => {
      for (let asset = queue.shift(); asset; asset = queue.shift()) {
        try {
          await download(cache, asset)
          done += asset.size
          await tell({ type: 'progress', done, total })
        } catch (error) {
          failures.push(error)
        }
      }
    }),
  )
  if (failures.length > 0) throw failures[0]
}

async function removeOldFiles() {
  const cache = await caches.open(CACHE)
  const current = new Set(ASSETS.map((asset) => new URL(keyOf(asset)).href))
  for (const request of await cache.keys()) if (!current.has(request.url)) await cache.delete(request)
}

async function respond(request: Request, asset: Asset): Promise<Response> {
  const cached = await caches.match(keyOf(asset), { cacheName: CACHE }).catch(() => undefined)
  if (!cached) return fetch(request)
  const range = request.headers.get('Range')
  return range ? sliceResponse(await cached.blob(), range, cached.headers.get('Content-Type') ?? '') : cached
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    complete().catch(async (error: unknown) => {
      await tell({ type: 'incomplete' })
      throw error
    }),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(removeOldFiles().then(() => self.clients.claim()).then(() => tell({ type: 'ready' })))
})

self.addEventListener('message', (event) => {
  const message = event.data as ToWorker
  if (message.type === 'activate') void self.skipWaiting()
  if (message.type === 'check') {
    event.waitUntil(complete().then(() => tell({ type: 'ready' }), () => tell({ type: 'incomplete' })))
  }
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  const isHome = request.mode === 'navigate' && [urlOf(''), urlOf(INDEX)].includes(url.origin + url.pathname)
  const asset = byUrl.get(isHome ? urlOf(INDEX) : decodeURI(url.origin + url.pathname))
  if (asset) event.respondWith(respond(request, asset))
})
