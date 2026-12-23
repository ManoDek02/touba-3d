import * as THREE from 'three'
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

/**
 * Fusionne des bâtiments en une seule géométrie (repère : x est, y haut, z sud).
 * `aWall` : position le long du mur et longueur de ce mur, en mètres.
 * `aKind` : graine du bâtiment, puis 1 pour un toit.
 */
export function buildingGeometry(rings: readonly (readonly Point[])[]): THREE.BufferGeometry {
  const position: number[] = []
  const normal: number[] = []
  const wall: number[] = []
  const kind: number[] = []
  const index: number[] = []

  for (const ring of rings) {
    const seed = seedOf(ring[0])
    const height = guessHeight(Math.abs(signedArea(ring)), seed)
    ring.forEach(([x1, y1], i) => {
      const [x2, y2] = ring[(i + 1) % ring.length]
      const length = Math.hypot(x2 - x1, y2 - y1)
      if (length < 0.05) return
      const [nx, nz] = [(y2 - y1) / length, (x2 - x1) / length]
      const base = position.length / 3
      position.push(x1, 0, -y1, x2, 0, -y2, x2, height, -y2, x1, height, -y1)
      for (let k = 0; k < 4; k++) {
        normal.push(nx, 0, nz)
        kind.push(seed, 0)
      }
      wall.push(0, length, length, length, length, length, 0, length)
      index.push(base, base + 1, base + 2, base, base + 2, base + 3)
    })
    // Le toit est un peu plus bas que les murs, qui forment ainsi un garde-corps.
    const base = position.length / 3
    const roof = height - (height > 3 ? PARAPET_M : 0.02)
    for (const [x, y] of ring) {
      position.push(x, roof, -y)
      normal.push(0, 1, 0)
      wall.push(0, 0)
      kind.push(seed, 1)
    }
    const contour = ring.map(([x, y]) => new THREE.Vector2(x, y))
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(contour, [])) index.push(base + a, base + b, base + c)
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('normal', new THREE.BufferAttribute(Int8Array.from(normal, (v) => Math.round(v * 127)), 3, true))
  geometry.setAttribute('aWall', new THREE.Float32BufferAttribute(wall, 2))
  geometry.setAttribute('aKind', new THREE.Float32BufferAttribute(kind, 2))
  geometry.setIndex(index)
  geometry.computeBoundingSphere()
  return geometry
}
