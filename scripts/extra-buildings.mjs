// Bâtiments absents d'OpenStreetMap, d'après les contours que Microsoft tire d'images
// satellite (Global ML Building Footprints, licence ODbL).
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'

const CELL_M = 40
/** Secteurs dans lesquels on mesure le décalage entre les deux sources. */
const SHIFT_CELL_M = 500
/** Place de la mosquée, modélisée à la main. */
const CLEAR_AROUND_MOSQUE_M = 170

const centroid = (ring) => ring.reduce(([x, y], p) => [x + p[0] / ring.length, y + p[1] / ring.length], [0, 0])
const median = (values) => values.toSorted((a, b) => a - b)[values.length >> 1]

export const isInside = ([x, y], ring) =>
  ring.reduce((inside, [x1, y1], i) => {
    const [x2, y2] = ring[(i + 1) % ring.length]
    return y1 > y !== y2 > y && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1 ? !inside : inside
  }, false)

const side = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
const cross = (a, b, c, d) => side(a, b, c) > 0 !== side(a, b, d) > 0 && side(c, d, a) > 0 !== side(c, d, b) > 0
const edges = (ring) => ring.map((p, i) => [p, ring[(i + 1) % ring.length]])
export const overlaps = (a, b) =>
  a.some((p) => isInside(p, b)) || b.some((p) => isInside(p, a)) ||
  edges(a).some(([p, q]) => edges(b).some(([r, s]) => cross(p, q, r, s)))

/** Range des formes par cases, pour ne comparer que des voisines. */
class Grid {
  cells = new Map();
  *keys(points) {
    const range = (axis) => {
      const values = points.map((p) => p[axis])
      return [Math.floor(Math.min(...values) / CELL_M), Math.floor(Math.max(...values) / CELL_M)]
    }
    const [[x1, x2], [y1, y2]] = [range(0), range(1)]
    for (let x = x1; x <= x2; x++) for (let y = y1; y <= y2; y++) yield `${x},${y}`
  }
  add(points, item = points) {
    for (const key of this.keys(points)) this.cells.has(key) ? this.cells.get(key).push(item) : this.cells.set(key, [item])
  }
  near(points) {
    return new Set([...this.keys(points)].flatMap((key) => this.cells.get(key) ?? []))
  }
}

/** Les deux sources viennent d'images différentes : décalage médian, secteur par secteur. */
function measureShifts(rings, known, area) {
  const samples = new Map()
  for (const ring of rings) {
    const [x, y] = centroid(ring)
    const size = area(ring)
    let best = null
    for (const other of known.near([[x - 8, y - 8], [x + 8, y + 8]])) {
      const [ox, oy] = centroid(other)
      const distance = Math.hypot(ox - x, oy - y)
      if (distance < (best?.distance ?? 8) && Math.abs(area(other) / size - 1) < 0.25) best = { distance, dx: ox - x, dy: oy - y }
    }
    if (!best) continue
    const key = [x, y].map((v) => Math.floor(v / SHIFT_CELL_M)).join()
    if (!samples.has(key)) samples.set(key, [])
    samples.get(key).push(best)
  }
  return ([x, y]) => {
    const found = samples.get([x, y].map((v) => Math.floor(v / SHIFT_CELL_M)).join()) ?? []
    return found.length < 15 ? [0, 0] : [median(found.map((s) => s.dx)), median(found.map((s) => s.dy))]
  }
}

/**
 * @param file fichier .csv.gz de Microsoft
 * @param options `known` : contours OSM ; `roads` : segments de rue ; `cemeteries` : contours ;
 *   `project` : longitude et latitude vers mètres ; `bounds` : zone couverte ; `area` : surface d'un contour.
 */
export function readExtraBuildings(file, { known, roads, cemeteries, project, bounds, area }) {
  const rings = []
  for (const line of gunzipSync(readFileSync(file)).toString().split('\n')) {
    if (!line) continue
    const outline = JSON.parse(line).geometry.coordinates[0].slice(0, -1)
    const [lng, lat] = outline[0]
    if (lng < bounds.minLon || lng > bounds.maxLon || lat < bounds.minLat || lat > bounds.maxLat) continue
    const ring = outline.map(project)
    if (area(ring) < 0) ring.reverse()
    if (area(ring) > 12) rings.push(ring)
  }

  const [knownGrid, roadGrid] = [new Grid(), new Grid()]
  for (const ring of known) knownGrid.add(ring)
  for (const segment of roads) roadGrid.add(segment)
  const shiftAt = measureShifts(rings, knownGrid, area)

  const skipped = { 'déjà connus': 0, 'sur une rue': 0, 'cimetière ou mosquée': 0 }
  const kept = rings
    .map((ring) => {
      const [dx, dy] = shiftAt(centroid(ring))
      return ring.map(([x, y]) => [x + dx, y + dy])
    })
    .filter((ring) => {
      const center = centroid(ring)
      const reason = [...knownGrid.near(ring)].some((other) => overlaps(ring, other))
        ? 'déjà connus'
        : [...roadGrid.near(ring)].some(([a, b]) => isInside(a, ring) || edges(ring).some(([p, q]) => cross(a, b, p, q)))
          ? 'sur une rue'
          : Math.hypot(...center) < CLEAR_AROUND_MOSQUE_M || cemeteries.some((ring) => isInside(center, ring))
            ? 'cimetière ou mosquée'
            : null
      if (reason) skipped[reason]++
      return !reason
    })
  console.log(`Microsoft : ${rings.length} contours, ${kept.length} ajoutés. Écartés :`, skipped)
  return kept
}
