import * as THREE from 'three'
import type { LocalPoint } from '../../../domain/geo'
import type { MosqueMaterials } from './materials'

/** Arc outrepassé légèrement brisé, du sol au sommet, centré sur x = 0. */
export function archPath(width: number, height: number, bottom = 0): THREE.Vector2[] {
  const r = width / 2
  const rise = r * 1.12
  const spring = bottom + height - rise
  const points = [new THREE.Vector2(-r * 0.9, bottom), new THREE.Vector2(r * 0.9, bottom)]
  const steps = 14
  for (let i = 0; i <= steps; i++) {
    const a = -0.28 + ((Math.PI + 0.56) * i) / steps
    const y = Math.sin(a)
    points.push(new THREE.Vector2(Math.cos(a) * r, spring + (y > 0 ? y ** 0.92 * rise : y * r)))
  }
  return points
}

const extrude = (shape: THREE.Shape, depth: number) =>
  new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 6 })

export function archedWall(width: number, height: number, arch: { width: number; height: number; bottom?: number }, depth: number) {
  const w = width / 2
  const shape = new THREE.Shape([
    new THREE.Vector2(-w, 0), new THREE.Vector2(w, 0), new THREE.Vector2(w, height), new THREE.Vector2(-w, height),
  ])
  shape.holes.push(new THREE.Path(archPath(arch.width, arch.height, arch.bottom ?? 0.001)))
  return extrude(shape, depth).translate(0, 0, -depth)
}

/** Encadrement clair qui souligne l'arc, en légère saillie. */
export function archTrim(arch: { width: number; height: number; bottom?: number }, thickness = 0.28) {
  const bottom = arch.bottom ?? 0
  const shape = new THREE.Shape(archPath(arch.width + thickness * 2, arch.height + thickness, bottom))
  shape.holes.push(new THREE.Path(archPath(arch.width, arch.height, bottom + 0.001)))
  return extrude(shape, 0.22).translate(0, 0, -0.08)
}

export const archPane = (width: number, height: number, bottom = 0) =>
  new THREE.ShapeGeometry(new THREE.Shape(archPath(width, height, bottom)), 6)

const area = (outline: readonly LocalPoint[]) =>
  outline.reduce((sum, [x, y], i) => {
    const [x2, y2] = outline[(i + 1) % outline.length]
    return sum + (x * y2 - x2 * y) / 2
  }, 0)

export const counterClockwise = (outline: readonly LocalPoint[]): readonly LocalPoint[] =>
  area(outline) < 0 ? [...outline].reverse() : outline

/** Décale un contour anti-horaire vers l'extérieur (ou l'intérieur si négatif). */
export function offsetOutline(outline: readonly LocalPoint[], distance: number): LocalPoint[] {
  const n = outline.length
  const normal = (i: number) => {
    const [[x1, y1], [x2, y2]] = [outline[(i + n) % n], outline[(i + 1) % n]]
    const length = Math.hypot(x2 - x1, y2 - y1)
    return [(y2 - y1) / length, (x1 - x2) / length]
  }
  return outline.map(([x, y], i) => {
    const [ax, ay] = normal(i - 1)
    const [bx, by] = normal(i)
    const k = distance / Math.max(0.35, 1 + ax * bx + ay * by)
    return [x + (ax + bx) * k, y + (ay + by) * k]
  })
}

export function slab(outline: readonly LocalPoint[], bottom: number, height: number, material: THREE.Material | THREE.Material[]) {
  const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)))
  const mesh = new THREE.Mesh(extrude(shape, height).rotateX(-Math.PI / 2), material)
  mesh.position.y = bottom
  return mesh
}

interface Slot {
  x: number
  y: number
  angle: number
  stretch: number
  index: number
}

/** Découpe chaque côté du contour en travées d'environ `size` mètres. */
function slots(outline: readonly LocalPoint[], size: number, minimum = 0): Slot[] {
  return outline.flatMap(([x1, y1], i) => {
    const [x2, y2] = outline[(i + 1) % outline.length]
    const length = Math.hypot(x2 - x1, y2 - y1)
    if (length < minimum) return []
    const count = Math.max(1, Math.round(length / size))
    return Array.from({ length: count }, (_, index) => {
      const t = (index + 0.5) / count
      return { x: x1 + (x2 - x1) * t, y: y1 + (y2 - y1) * t, angle: Math.atan2(y2 - y1, x2 - x1), stretch: length / count / size, index }
    })
  })
}

/** Pose un élément par travée ; sa face avant (+z) regarde vers l'extérieur. */
function repeatAlong(list: readonly Slot[], geometry: THREE.BufferGeometry, material: THREE.Material, altitude: number, stretch = true) {
  const mesh = new THREE.InstancedMesh(geometry, material, list.length)
  const dummy = new THREE.Object3D()
  list.forEach((slot, i) => {
    dummy.position.set(slot.x, altitude, -slot.y)
    dummy.rotation.y = slot.angle
    dummy.scale.x = stretch ? slot.stretch : 1
    dummy.updateMatrix()
    mesh.setMatrixAt(i, dummy.matrix)
  })
  mesh.computeBoundingSphere()
  return mesh
}

function merlon(width: number, height: number) {
  const w = width / 2
  const steps = [[-w, 0], [w, 0], [w, 0.45], [w * 0.62, 0.45], [w * 0.62, 0.75], [w * 0.28, 0.75], [w * 0.28, 1], [-w * 0.28, 1], [-w * 0.28, 0.75], [-w * 0.62, 0.75], [-w * 0.62, 0.45], [-w, 0.45]]
  return extrude(new THREE.Shape(steps.map(([x, y]) => new THREE.Vector2(x, y * height))), 0.4).translate(0, 0, -0.4)
}

export function crenellations(outline: readonly LocalPoint[], altitude: number, material: THREE.Material, size = 1.7) {
  return repeatAlong(slots(outline, size), merlon(size * 0.68, 1.35), material, altitude, false)
}

export interface ArcadeOptions {
  floor: number
  height: number
  bay: number
  arch: { width: number; height: number }
  wall: THREE.Material
  frieze: THREE.Material
  /** Vitrage ou claustra des travées ; une sur `openEvery` reste ouverte. */
  infill: THREE.Material
  openEvery: number
  /** Rangée haute de petites fenêtres. */
  clerestory?: { bottom: number; width: number; height: number }
}

/** Bâtiment à arcades : murs percés, intérieur en retrait, toit et merlons. */
export function arcadeBuilding(contour: readonly LocalPoint[], options: ArcadeOptions, m: MosqueMaterials) {
  const outline = counterClockwise(contour)
  const { floor, height, bay, arch, wall, clerestory } = options
  const group = new THREE.Group()
  const bays = slots(outline, bay, bay * 0.75)
  const plain = slots(outline, bay, 0).filter((slot) => !bays.some((b) => b.x === slot.x && b.y === slot.y))

  group.add(slab(offsetOutline(outline, -1.5), floor, height - 0.4, m.interior))
  group.add(slab(offsetOutline(outline, -0.05), floor + height - 0.5, 0.5, m.roof))
  group.add(repeatAlong(bays, archedWall(bay, height, arch, 0.7), wall, floor))
  if (plain.length > 0) group.add(repeatAlong(plain, new THREE.BoxGeometry(bay, height, 0.7).translate(0, height / 2, -0.35), wall, floor))
  group.add(repeatAlong(bays, archTrim(arch), m.trim, floor, false))
  const column = new THREE.CylinderGeometry(0.24, 0.24, arch.height * 0.62, 8)
  for (const side of [-1, 1]) {
    group.add(repeatAlong(bays, column.clone().translate((side * arch.width) / 2 + side * 0.12, arch.height * 0.31, 0.02), m.trim, floor, false))
  }
  const closed = bays.filter((slot) => slot.index % options.openEvery !== Math.floor(options.openEvery / 2))
  group.add(repeatAlong(closed, archPane(arch.width, arch.height).translate(0, 0, -0.45), options.infill, floor, false))

  if (clerestory) {
    for (const x of [-bay * 0.24, bay * 0.24]) {
      const { width, height: h, bottom } = clerestory
      group.add(repeatAlong(bays, archPane(width, h, bottom).translate(x, 0, 0.04), m.glass, floor))
      group.add(repeatAlong(bays, archTrim({ width, height: h, bottom }, 0.16).translate(x, 0, 0), m.trim, floor))
    }
  }
  // La frise est une texture de 2 × 1 : les UV d'une boîte vont de 0 à 1.
  group.add(repeatAlong(slots(outline, 1.6), new THREE.BoxGeometry(1.62, 0.75, 0.3).translate(0, height - 0.95, -0.02), options.frieze, floor))
  group.add(repeatAlong(slots(outline, bay), new THREE.BoxGeometry(bay * 1.02, 0.3, 0.95).translate(0, height - 0.15, -0.25), m.trim, floor))
  group.add(crenellations(outline, floor + height, wall === m.pink ? m.pink : m.trim))
  return group
}
