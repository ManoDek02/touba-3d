import { Earcut } from 'three/src/extras/Earcut.js'
import type { Point } from './cityData'

const FLOOR_M = 3.1
const PARAPET_M = 0.6

const signedArea = (ring: readonly Point[]) =>
  ring.reduce((sum, [x, y], i) => {
    const [x2, y2] = ring[(i + 1) % ring.length]
    return sum + (x * y2 - x2 * y) / 2
  }, 0)

/** Nombre pseudo-aléatoire stable entre 0 et 1, tiré de la position du bâtiment. */
export function seedOf([x, y]: Point): number {
  const s = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453
  return s - Math.floor(s)
}

/** OSM ne donne aucune hauteur à Touba : on la suppose, surtout basse, selon la surface. */
export function guessHeight(area: number, seed: number): number {
  if (area < 25) return 2.8
  const floors = seed < 0.62 ? 1 : seed < 0.92 ? 2 : 3
  // Moins d'un mètre au-dessus du dernier étage : pas de place pour d'autres fenêtres.
  return 0.6 + FLOOR_M * floors + seed * 0.4
}

/** Tableaux prêts pour la carte graphique. Ils passent d'un fil à l'autre sans copie. */
export interface BuildingArrays {
  position: Float32Array<ArrayBuffer>
  normal: Int8Array<ArrayBuffer>
  /** Position le long du mur et longueur de ce mur, en mètres. */
  wall: Float32Array<ArrayBuffer>
  /** Graine du bâtiment, puis 1 pour un toit. */
  kind: Float32Array<ArrayBuffer>
  index: Uint32Array<ArrayBuffer>
  /** Sphère englobante : centre x, y, z et rayon. */
  sphere: [number, number, number, number]
}

/** Fusionne des bâtiments en une seule géométrie (repère : x est, y haut, z sud). */
export function buildingArrays(rings: readonly (readonly Point[])[]): BuildingArrays {
  // Par sommet du contour : quatre points de mur, un de toit, et au plus trois triangles.
  const corners = rings.reduce((sum, ring) => sum + ring.length, 0)
  const position = new Float32Array(corners * 15)
  const normal = new Int8Array(corners * 15)
  const wall = new Float32Array(corners * 10)
  const kind = new Float32Array(corners * 10)
  const index = new Uint32Array(corners * 9)
  const low = [Infinity, Infinity]
  const high = [-Infinity, -Infinity]
  let top = 0
  let v = 0
  let t = 0

  const vertex = (x: number, y: number, z: number, nx: number, ny: number, nz: number, along: number, length: number, seed: number, roof: number) => {
    position.set([x, y, z], v * 3)
    normal.set([Math.round(nx * 127), Math.round(ny * 127), Math.round(nz * 127)], v * 3)
    wall.set([along, length], v * 2)
    kind.set([seed, roof], v * 2)
    v++
  }

  for (const ring of rings) {
    const seed = seedOf(ring[0])
    const height = guessHeight(Math.abs(signedArea(ring)), seed)
    top = Math.max(top, height)
    ring.forEach(([x1, y1], i) => {
      const [x2, y2] = ring[(i + 1) % ring.length]
      const length = Math.hypot(x2 - x1, y2 - y1)
      if (length < 0.05) return
      const [nx, nz] = [(y2 - y1) / length, (x2 - x1) / length]
      index.set([v, v + 1, v + 2, v, v + 2, v + 3], t)
      t += 6
      vertex(x1, 0, -y1, nx, 0, nz, 0, length, seed, 0)
      vertex(x2, 0, -y2, nx, 0, nz, length, length, seed, 0)
      vertex(x2, height, -y2, nx, 0, nz, length, length, seed, 0)
      vertex(x1, height, -y1, nx, 0, nz, 0, length, seed, 0)
    })
    // Le toit est un peu plus bas que les murs, qui forment ainsi un garde-corps.
    const base = v
    const roof = height - (height > 3 ? PARAPET_M : 0.02)
    for (const [x, y] of ring) {
      vertex(x, roof, -y, 0, 1, 0, 0, 0, seed, 1)
      low[0] = Math.min(low[0], x)
      low[1] = Math.min(low[1], -y)
      high[0] = Math.max(high[0], x)
      high[1] = Math.max(high[1], -y)
    }
    for (const corner of Earcut.triangulate(ring.flat(), [])) index[t++] = base + corner
  }

  const size = [high[0] - low[0], top, high[1] - low[1]]
  return {
    position: position.slice(0, v * 3),
    normal: normal.slice(0, v * 3),
    wall: wall.slice(0, v * 2),
    kind: kind.slice(0, v * 2),
    index: index.slice(0, t),
    sphere: [low[0] + size[0] / 2, top / 2, low[1] + size[2] / 2, Math.hypot(...size) / 2],
  }
}
