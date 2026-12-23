// Construit public/data/city.bin : bâtiments, arbres et lampadaires de la scène 3D,
// d'après les tuiles du projet (OpenStreetMap), complétées par les contours de Microsoft.
// Usage : npm run data:city -- 033303021.csv.gz
// Ce fichier (16 Mo, secteur 033303021, région Senegal) est listé dans
// https://minedbuildings.z5.web.core.windows.net/global-buildings/dataset-links.csv
// Le format est décrit dans src/map/scene/cityData.ts
import { openSync, readSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { classifyRings, VectorTile } from '@mapbox/vector-tile'
import { PbfReader } from 'pbf'
import { PMTiles } from 'pmtiles'
import { readExtraBuildings } from './extra-buildings.mjs'

const extraFile = process.argv[2]
if (!extraFile) throw new Error('Indiquez le fichier de Microsoft : voir l’en-tête de ce script')

const ORIGIN = [-15.87555, 14.8632] // MOSQUE_ORIGIN
const CHUNK_M = 500
const ZOOM = 15
const LAMP_SPACING_M = 42
// Dessinés à la main dans src/map/scene/mosque : la mosquée et ses annexes.
const LANDMARKS = new Set([362222045, 362586641, 362586730, 362586731].map((id) => 2 ** 45 + id))

const path = (file) => fileURLToPath(new URL(`../public/${file}`, import.meta.url))
const file = openSync(path('tiles/touba.pmtiles'), 'r')
const tiles = new PMTiles({
  getKey: () => 'touba',
  getBytes: async (offset, length) => {
    const bytes = new Uint8Array(length)
    readSync(file, bytes, 0, length, offset)
    return { data: bytes.buffer }
  },
})

const mercX = (lng) => (lng + 180) / 360
const mercY = (lat) => (1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2
const metersPerWorld = 2 * Math.PI * 6_371_008.8 * Math.cos((ORIGIN[1] * Math.PI) / 180)
const origin = [mercX(ORIGIN[0]), mercY(ORIGIN[1])]
const n = 2 ** ZOOM

const area = (ring) =>
  ring.reduce((sum, [x, y], i) => {
    const [x2, y2] = ring[(i + 1) % ring.length]
    return sum + (x * y2 - x2 * y) / 2
  }, 0)

const buildings = new Map()
const trees = new Map()
const lamps = new Map()
const roads = []
const cemeteries = []

const { minLon, minLat, maxLon, maxLat } = await tiles.getHeader()
for (let tx = Math.floor(mercX(minLon) * n); tx <= mercX(maxLon) * n; tx++) {
  for (let ty = Math.floor(mercY(maxLat) * n); ty <= mercY(minLat) * n; ty++) {
    const tile = await tiles.getZxy(ZOOM, tx, ty)
    if (!tile) continue
    const { layers } = new VectorTile(new PbfReader(new Uint8Array(tile.data)))
    // Mètres depuis la mosquée : x vers l'est, y vers le nord.
    const toMeters = ({ x, y }, extent) => [
      ((tx + x / extent) / n - origin[0]) * metersPerWorld,
      -((ty + y / extent) / n - origin[1]) * metersPerWorld,
    ]

    for (let i = 0; i < (layers.buildings?.length ?? 0); i++) {
      const feature = layers.buildings.feature(i)
      if (feature.type !== 3 || LANDMARKS.has(feature.id)) continue
      const rings = classifyRings(feature.loadGeometry())
        .map(([outer]) => outer.slice(0, -1).map((p) => toMeters(p, feature.extent)))
        .map((ring) => (area(ring) < 0 ? ring.reverse() : ring))
        .filter((ring) => ring.length >= 3 && area(ring) > 6)
      const total = rings.reduce((sum, ring) => sum + area(ring), 0)
      // Un bâtiment à cheval sur deux tuiles y figure deux fois : on garde le plus complet.
      if (total > (buildings.get(feature.id)?.total ?? 0)) buildings.set(feature.id, { total, rings })
    }
    for (let i = 0; i < (layers.landuse?.length ?? 0); i++) {
      const feature = layers.landuse.feature(i)
      if (feature.type !== 3 || feature.properties.kind !== 'cemetery') continue
      for (const [outer] of classifyRings(feature.loadGeometry())) cemeteries.push(outer.map((p) => toMeters(p, feature.extent)))
    }
    for (let i = 0; i < (layers.pois?.length ?? 0); i++) {
      const feature = layers.pois.feature(i)
      if (feature.properties.kind === 'tree') trees.set(feature.id, toMeters(feature.loadGeometry()[0][0], feature.extent))
    }
    for (let i = 0; i < (layers.roads?.length ?? 0); i++) {
      const feature = layers.roads.feature(i)
      if (['highway', 'major_road', 'minor_road'].includes(feature.properties.kind)) {
        for (const line of feature.loadGeometry()) {
          const points = line.map((p) => toMeters(p, feature.extent))
          for (let k = 1; k < points.length; k++) roads.push([points[k - 1], points[k]])
        }
      }
      if (feature.properties.kind !== 'major_road') continue
      for (const line of feature.loadGeometry()) {
        let walked = 0
        let side = 1
        for (let k = 1; k < line.length; k++) {
          const [x1, y1] = toMeters(line[k - 1], feature.extent)
          const [x2, y2] = toMeters(line[k], feature.extent)
          const length = Math.hypot(x2 - x1, y2 - y1)
          for (; walked < length; walked += LAMP_SPACING_M) {
            const [dx, dy] = [(x2 - x1) / length, (y2 - y1) / length]
            const lamp = [x1 + dx * walked - dy * 6 * side, y1 + dy * walked + dx * 6 * side]
            // Grille de 20 m : évite les doublons aux carrefours et entre tuiles.
            lamps.set(lamp.map((v) => Math.round(v / 20)).join(), lamp)
            side = -side
          }
          walked -= length
        }
      }
    }
  }
}

const chunks = new Map()
const chunkAt = ([x, y]) => {
  const [cx, cy] = [Math.floor(x / CHUNK_M), Math.floor(y / CHUNK_M)]
  const key = `${cx},${cy}`
  if (!chunks.has(key)) chunks.set(key, { cx, cy, rings: [], trees: [], lamps: [] })
  return chunks.get(key)
}
const known = [...buildings.values()].flatMap(({ rings }) => rings)
const extra = readExtraBuildings(extraFile, {
  known, roads, cemeteries, area,
  bounds: { minLon, minLat, maxLon, maxLat },
  project: ([lng, lat]) => [(mercX(lng) - origin[0]) * metersPerWorld, (origin[1] - mercY(lat)) * metersPerWorld],
})
for (const ring of [...known, ...extra]) chunkAt(ring[0]).rings.push(ring)
for (const tree of trees.values()) chunkAt(tree).trees.push(tree)
for (const lamp of lamps.values()) chunkAt(lamp).lamps.push(lamp)

const header = [chunks.size]
const body = []
for (const { cx, cy, rings, trees, lamps } of chunks.values()) {
  header.push(cx, cy, body.length, rings.length, trees.length, lamps.length)
  const push = ([x, y]) => body.push(Math.round((x - cx * CHUNK_M) * 10), Math.round((y - cy * CHUNK_M) * 10))
  for (const ring of rings) {
    body.push(ring.length)
    ring.forEach(push)
  }
  trees.forEach(push)
  lamps.forEach(push)
}
if (body.some((v) => Math.abs(v) > 32767)) throw new Error('Coordonnée hors du format 16 bits')

const output = Buffer.concat([Buffer.from(Int32Array.from(header).buffer), Buffer.from(Int16Array.from(body).buffer)])
writeFileSync(path('data/city.bin'), output)
console.log(`${known.length + extra.length} bâtiments, ${trees.size} arbres, ${lamps.size} lampadaires, ${chunks.size} blocs, ${Math.round(output.length / 1024)} Ko`)
