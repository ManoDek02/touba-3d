import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Vehicle } from './layout'

/** Donne une couleur unie à une forme, pour en fusionner plusieurs avec un seul matériau. */
function paint(geometry: THREE.BufferGeometry, color: string) {
  const plain = geometry.index ? geometry.toNonIndexed() : geometry
  const { r, g, b } = new THREE.Color(color)
  const colors = new Float32Array(plain.getAttribute('position').count * 3)
  for (let i = 0; i < colors.length; i += 3) colors.set([r, g, b], i)
  return plain.setAttribute('color', new THREE.BufferAttribute(colors, 3))
}

/** Pavé posé à la hauteur `y`. `taper` rétrécit le dessus, comme un pare-brise incliné. */
function block([w, h, d]: readonly [number, number, number], [x, y, z]: readonly [number, number, number], color: string, taper = 1) {
  const geometry = new THREE.BoxGeometry(w, h, d)
  const p = geometry.getAttribute('position')
  for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setXYZ(i, p.getX(i) * taper, p.getY(i), p.getZ(i) * (0.4 + taper * 0.6))
  geometry.computeVertexNormals()
  return paint(geometry.translate(x, y + h / 2, z), color)
}

const sleeve = (side: number, forward: number) =>
  new THREE.CylinderGeometry(0.06, 0.115, 0.62, 6).rotateZ(side * 0.2).rotateY(0).translate(side * 0.27, 1.08, forward)
const lathe = (profile: readonly (readonly [number, number])[]) =>
  new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 10).scale(1, 1, 0.72)
const head = (y: number) => [
  new THREE.SphereGeometry(0.105, 9, 7).scale(0.92, 1.18, 1).translate(0, y, 0),
  new THREE.CylinderGeometry(0.05, 0.06, 0.12, 6).translate(0, y - 0.12, 0),
]
const hand = (x: number, y: number, z: number) => new THREE.SphereGeometry(0.05, 6, 5).translate(x, y, z)
const cap = (y: number) => new THREE.SphereGeometry(0.118, 9, 5, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, y + 0.03, -0.008)

/** Silhouettes en boubou, sans visage, tournées vers +z : boubou, peau, puis coiffe. */
export const personParts = {
  upright: () => [
    mergeGeometries([
      lathe([[0.27, 0.06], [0.25, 0.45], [0.2, 0.95], [0.225, 1.3], [0.19, 1.4], [0.07, 1.47]]), sleeve(1, 0.05), sleeve(-1, -0.03),
    ]),
    mergeGeometries([...head(1.6), hand(0.33, 0.75, 0.06), hand(-0.33, 0.75, -0.04)]),
    cap(1.6),
  ],
  // Assis en tailleur : le boubou s'étale au sol.
  seated: () => [
    mergeGeometries([lathe([[0.46, 0.02], [0.44, 0.16], [0.26, 0.3], [0.215, 0.62], [0.185, 0.74], [0.07, 0.81]]).translate(0, 0, 0)]),
    mergeGeometries([...head(0.94), hand(0.2, 0.3, 0.24), hand(-0.2, 0.3, 0.24)]),
    cap(0.94),
  ],
}

const CAR_COLORS = ['#d9d9d4', '#8d959c', '#33424f', '#a83a2c', '#e8e4da', '#5b6b52']

export function vehicleGeometry(kind: Vehicle['kind'], index: number) {
  const wheels = (reach: number, side: number, radius: number) =>
    [[reach, side], [reach, -side], [-reach, side], [-reach, -side]].map(([x, z]) =>
      paint(new THREE.CylinderGeometry(radius, radius, 0.22, 12).rotateX(Math.PI / 2).translate(x, radius, z), '#1d1c1b'))
  if (kind === 'bus') {
    return mergeGeometries([
      block([6.2, 0.95, 2.05], [0, 0.45, 0], '#1f4f9c'),
      block([6.2, 0.22, 2.07], [0, 1.4, 0], '#f2c230'),
      block([6.1, 0.65, 2], [0, 1.62, 0], '#222a30', 0.98),
      ...[-2.95, -1.5, 0, 1.5, 2.9].map((x) => block([0.16, 0.66, 2.04], [x, 1.62, 0], '#f1ede2')),
      block([6.1, 0.18, 2.02], [0, 2.28, 0], '#f1ede2', 0.96),
      block([4, 0.1, 1.5], [-0.3, 2.5, 0], '#6a5a48'),
      block([0.06, 0.2, 1.6], [3.12, 0.85, 0], '#f7f0d2'),
      ...wheels(2, 0.92, 0.42),
    ])
  }
  const color = kind === 'taxi' ? '#eebb1e' : CAR_COLORS[index % CAR_COLORS.length]
  return mergeGeometries([
    block([4.3, 0.55, 1.76], [0, 0.32, 0], color, 0.97),
    block([2.4, 0.5, 1.62], [-0.25, 0.86, 0], '#20272c', 0.76),
    block([1.7, 0.06, 1.36], [-0.25, 1.36, 0], kind === 'taxi' ? '#1d1c1b' : color),
    block([0.05, 0.14, 1.4], [2.12, 0.6, 0], '#f7f0d2'),
    block([0.05, 0.14, 1.4], [-2.12, 0.6, 0], '#9c2a1e'),
    ...wheels(1.35, 0.8, 0.32),
  ])
}

const CLOTHS = ['#c8412f', '#2f6fb3', '#2f8f5b', '#e0a32e', '#7a3f8c', '#e8e2d2']
const GOODS = ['#e07b39', '#c8412f', '#f0cf65', '#6f9c4a', '#8c5a34', '#f3efe6', '#3d6ea8']

/** Étal de marché : un grand parasol, une table et sa marchandise, tourné vers +z. */
export function stallGeometry(index: number) {
  const parts = [
    paint(new THREE.ConeGeometry(1.95, 0.75, 8).translate(0, 2.75, 0), CLOTHS[index % CLOTHS.length]),
    paint(new THREE.CylinderGeometry(0.04, 0.05, 2.6, 6).translate(0, 1.3, 0), '#8a7a66'),
    block([2.3, 0.07, 0.95], [0, 0.74, 0.75], '#8c6844'),
    block([2.34, 0.6, 0.03], [0, 0.17, 1.22], CLOTHS[(index + 2) % CLOTHS.length]),
    block([0.42, 0.42, 0.42], [-1.15, 0, -0.6], '#8c6844'),
  ]
  for (let i = 0; i < 12; i++) {
    const [column, row] = [i % 6, Math.floor(i / 6)]
    const height = 0.1 + ((i * 7 + index * 3) % 5) * 0.035
    parts.push(block([0.28, height, 0.3], [-0.95 + column * 0.38, 0.81, 0.55 + row * 0.38], GOODS[(i * 3 + index) % GOODS.length], 0.8))
  }
  return mergeGeometries(parts)
}

/** Bac de pierre au pied des palmiers du parvis. */
export const planterGeometry = () => paint(new THREE.CylinderGeometry(1.15, 1.2, 0.45, 12).translate(0, 0.225, 0), '#d8c8a8')
export const matGeometry = (color: number) =>
  paint(new THREE.BoxGeometry(3.4, 0.03, 3.4).translate(0, 0.02, 0), ['#9c2f3a', '#2f5d8c', '#3f7a52', '#b5762c'][Math.floor(color * 4)])
/** Une aile, attachée au corps en x = 0. */
export function wingGeometry(side: 1 | -1) {
  const geometry = new THREE.BufferGeometry()
  const outline = [0, 0, 0.16, side * 0.5, 0.03, 0.02, 0, 0, -0.14, 0, 0, 0.3, 0, 0, -0.24, side * 0.08, 0, 0]
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(outline, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(12).fill(0), 2))
  geometry.computeVertexNormals()
  return paint(geometry, '#4a443e')
}
