import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { ANNEX_LOCAL, ESPLANADE_LOCAL, GALLERY_LOCAL, MOSQUE_ANGLE, MOSQUE_FOOTPRINT, MOSQUE_ORIGIN } from '../../../data/mosque'
import { toLocal, type LocalPoint } from '../../../domain/geo'
import type { Glow } from '../glow'
import type { MosqueMaterials } from './materials'
import { createRandom } from './textures'

const ROBES = ['#ffffff', '#f4efe2', '#2a5ea8', '#1f7a5a', '#7a2f4a', '#e0a13a', '#f0f4f8', '#5b3d8a', '#c8553d', '#26303f']
const SKINS = ['#4a3024', '#3c261c', '#5a3b2a']
const CAPS = ['#f3efe6', '#f3efe6', '#1f2430', '#7a2f2a', '#2f5d4a']

export function isInside([x, y]: LocalPoint, polygon: readonly LocalPoint[]): boolean {
  let inside = false
  polygon.forEach(([x1, y1], i) => {
    const [x2, y2] = polygon[(i + 1) % polygon.length]
    if (y1 > y !== y2 > y && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1) inside = !inside
  })
  return inside
}

/** Vrai si un disque de rayon `margin` tient sur le parvis sans toucher un bâtiment. */
export function isFree([x, y]: LocalPoint, margin: number): boolean {
  const mosque = MOSQUE_FOOTPRINT.map((p) => toLocal(p, MOSQUE_ORIGIN, MOSQUE_ANGLE))
  return Array.from({ length: 8 }, (_, i): LocalPoint => [
    x + Math.cos((i * Math.PI) / 4) * margin,
    y + Math.sin((i * Math.PI) / 4) * margin,
  ]).every((p) => isInside(p, ESPLANADE_LOCAL) && ![mosque, GALLERY_LOCAL, ANNEX_LOCAL].some((b) => isInside(p, b)))
}

function instances(points: readonly LocalPoint[], geometry: THREE.BufferGeometry, material: THREE.Material, altitude: number) {
  const mesh = new THREE.InstancedMesh(geometry, material, points.length)
  points.forEach(([x, y], i) => mesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, altitude, -y)))
  mesh.computeBoundingSphere()
  return mesh
}

/** Là où commence la promenade : personne ne doit y boucher la vue. */
export const WALK_START: LocalPoint = [70, -50]
const GROUPS = 150

/** Places des pèlerins sur le parvis, toujours les mêmes. */
export const crowd = once((): readonly LocalPoint[] => {
  const random = createRandom(21)
  const points: LocalPoint[] = []
  for (let tries = 0; points.length < GROUPS && tries < GROUPS * 30; tries++) {
    const lead: LocalPoint = [-95 + random() * 175, -60 + random() * 128]
    if (!isFree(lead, 7) || Math.hypot(lead[0] - WALK_START[0], lead[1] - WALK_START[1]) < 14) continue
    // On marche souvent en petits groupes.
    const group = 1 + Math.floor(random() * 3)
    for (let i = 0; i < group; i++) points.push([lead[0] + (random() - 0.5) * 3, lead[1] + (random() - 0.5) * 3])
  }
  return points
})

function once<T>(make: () => T): () => T {
  let value: T | undefined
  return () => (value ??= make())
}

/** Silhouettes en boubou, sans visage : elles donnent l'échelle et la vie du parvis. */
export function pilgrims(altitude: number, m: MosqueMaterials) {
  const profile = [[0.27, 0.06], [0.25, 0.45], [0.2, 0.95], [0.225, 1.3], [0.19, 1.4], [0.07, 1.47]]
  const sleeve = (side: number) =>
    new THREE.CylinderGeometry(0.065, 0.12, 0.62, 6).rotateZ(side * 0.2).translate(side * 0.27, 1.08, 0.02)
  const hand = (side: number) => new THREE.SphereGeometry(0.05, 6, 5).translate(side * 0.33, 0.75, 0.03)
  const robe = mergeGeometries([
    new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 10).scale(1, 1, 0.72),
    sleeve(1),
    sleeve(-1),
  ])
  const skin = mergeGeometries([
    new THREE.SphereGeometry(0.105, 10, 8).scale(0.92, 1.18, 1).translate(0, 1.6, 0),
    new THREE.CylinderGeometry(0.05, 0.06, 0.12, 6).translate(0, 1.48, 0),
    hand(1),
    hand(-1),
  ])
  const cap = new THREE.SphereGeometry(0.118, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 1.63, -0.008)

  const points = crowd()
  const random = createRandom(8)
  const pick = (colors: readonly string[]) => new THREE.Color(colors[Math.floor(random() * colors.length)])
  const meshes = [robe, skin, cap].map((geometry) => new THREE.InstancedMesh(geometry, m.robe, points.length))
  const dummy = new THREE.Object3D()
  points.forEach(([x, y], i) => {
    dummy.position.set(x, altitude, -y)
    dummy.rotation.y = random() * Math.PI * 2
    dummy.scale.setScalar(0.93 + random() * 0.13)
    dummy.updateMatrix()
    const colors = [pick(ROBES), pick(SKINS), pick(CAPS)]
    meshes.forEach((mesh, k) => {
      mesh.setMatrixAt(i, dummy.matrix)
      mesh.setColorAt(i, colors[k])
    })
  })
  for (const mesh of meshes) mesh.computeBoundingSphere()
  return meshes
}

export const LAMPS: readonly LocalPoint[] = [
  ...[-90, -64, -38, -12, 14].flatMap((x): LocalPoint[] => [[x, 66.5], [x, -58]]),
  ...[50, 74].flatMap((x): LocalPoint[] => [[x, 52], [x, -50]]),
  ...[-36, -18, 0, 46].map((y): LocalPoint => [76, y]),
  [30, 52], [26, -44], [50, 3], [50, -48],
].filter((p): p is LocalPoint => isInside(p as LocalPoint, ESPLANADE_LOCAL))
export const PARASOLS: readonly LocalPoint[] = [24, 30, 36, 42, 48].flatMap((x): LocalPoint[] => [[x, 57], [x, 63]])

/** Lampadaires à trois branches, parasols, et les halos des lampadaires. */
export function furniture(altitude: number, m: MosqueMaterials) {
  const arm = (angle: number) =>
    mergeGeometries([
      new THREE.CylinderGeometry(0.05, 0.05, 0.9, 5).rotateZ(Math.PI / 2).translate(0.45, 6.3, 0).rotateY(angle),
      new THREE.CylinderGeometry(0.24, 0.14, 0.55, 6).translate(0.9, 6.65, 0).rotateY(angle),
    ])
  const post = mergeGeometries([
    new THREE.CylinderGeometry(0.09, 0.18, 6.6, 7).translate(0, 3.3, 0),
    new THREE.CylinderGeometry(0.4, 0.45, 0.5, 8).translate(0, 0.25, 0),
    ...[0, 1, 2].map((i) => arm((i * Math.PI * 2) / 3)),
  ])
  const parasol = mergeGeometries([
    new THREE.ConeGeometry(2.7, 0.9, 4).rotateY(Math.PI / 4).translate(0, 3.5, 0),
    new THREE.CylinderGeometry(0.06, 0.06, 3.2, 5).translate(0, 1.6, 0),
  ])
  const glows = LAMPS.map(([x, y]): Glow => [x, altitude + 6.7, -y, 3.2, 0.9])
  const pools = LAMPS.map(([x, y]): Glow => [x, altitude + 0.08, -y, 13, 0.4])
  return {
    objects: [instances(LAMPS, post, m.cream, altitude), instances(PARASOLS, parasol, m.canvas, altitude)],
    glows,
    pools,
  }
}

/** Volée de marches devant une porte. */
export function steps(width: number, count: number, rise: number, m: MosqueMaterials) {
  const group = new THREE.Group()
  for (let i = 0; i < count; i++) {
    const depth = (count - i) * 0.7
    group.add(new THREE.Mesh(new THREE.BoxGeometry(width + (count - i) * 0.6, rise, depth).translate(0, rise * (i + 0.5), depth / 2), m.trim))
  }
  return group
}

