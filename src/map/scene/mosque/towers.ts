import * as THREE from 'three'
import type { MosqueMaterials } from './materials'
import { archPane, archTrim } from './walls'

/** Fût à pans coupés. `repeat` : répétition verticale de la texture, une fois par face. */
export function prism(bottom: number, top: number, height: number, material: THREE.Material, sides = 8, repeat = 1) {
  const geometry = new THREE.CylinderGeometry(top, bottom, height, sides).toNonIndexed()
  geometry.computeVertexNormals()
  const uv = geometry.getAttribute('uv')
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * sides, uv.getY(i) * repeat)
  return new THREE.Mesh(geometry.translate(0, height / 2, 0), material)
}

/** Empile des éléments : chaque ajout se pose sur le précédent. */
class Stack {
  readonly group = new THREE.Group()
  top = 0
  add(object: THREE.Object3D, height: number) {
    object.position.y = this.top
    this.group.add(object)
    this.top += height
    return this
  }
}

/** Arcs répartis autour d'un fût, face à l'extérieur. */
function ringOfArches(radius: number, altitude: number, width: number, height: number, m: MosqueMaterials, sides = 8) {
  const group = new THREE.Group()
  const apothem = radius * Math.cos(Math.PI / sides) + 0.05
  for (const [geometry, material] of [
    [archPane(width, height), m.glass],
    [archTrim({ width, height }, width * 0.14), m.trim],
  ] as const) {
    const mesh = new THREE.InstancedMesh(geometry, material, sides)
    const dummy = new THREE.Object3D()
    for (let i = 0; i < sides; i++) {
      const angle = ((i + 0.5) * Math.PI * 2) / sides
      dummy.position.set(Math.sin(angle) * apothem, altitude, Math.cos(angle) * apothem)
      dummy.rotation.y = angle
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
    }
    mesh.computeBoundingSphere()
    group.add(mesh)
  }
  return group
}

/** Boules et croissant dorés au sommet. */
export function finial(size: number, m: MosqueMaterials) {
  const group = new THREE.Group()
  const ball = (radius: number, y: number) => {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius * size, 12, 8), m.gold)
    mesh.position.y = y * size
    group.add(mesh)
  }
  group.add(new THREE.Mesh(new THREE.CylinderGeometry(0.05 * size, 0.09 * size, 2 * size, 6).translate(0, size, 0), m.gold))
  ball(0.3, 0.35)
  ball(0.22, 0.95)
  ball(0.15, 1.4)
  const crescent = new THREE.Mesh(new THREE.TorusGeometry(0.3 * size, 0.065 * size, 6, 18, Math.PI * 1.55), m.gold)
  crescent.position.y = 2.2 * size
  crescent.rotation.z = Math.PI / 2 + Math.PI * 0.225
  group.add(crescent)
  return group
}

/** Coupole côtelée au profil légèrement brisé. */
function domeShell(radius: number, material: THREE.Material, ribs = 24) {
  const profile = Array.from({ length: 25 }, (_, i) => {
    const a = -0.12 + ((Math.PI / 2 + 0.12) * i) / 24
    return new THREE.Vector2(Math.max(0, Math.cos(a)) * radius, (Math.sin(a) + 0.12 * Math.max(0, Math.sin(a)) ** 6 + 0.12) * radius)
  })
  const geometry = new THREE.LatheGeometry(profile, ribs * 4)
  const p = geometry.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const angle = Math.atan2(p.getZ(i), p.getX(i))
    const k = 1 + 0.014 * Math.abs(Math.cos((angle * ribs) / 2))
    p.setX(i, p.getX(i) * k)
    p.setZ(i, p.getZ(i) * k)
  }
  geometry.computeVertexNormals()
  return new THREE.Mesh(geometry, material)
}

/** Grande coupole : tambour à fenêtres, frise de mosaïque, calotte et fleuron. */
export function dome(radius: number, material: THREE.Material, m: MosqueMaterials) {
  const stack = new Stack()
  const drum = radius * 0.34
  stack.add(prism(radius * 1.12, radius * 1.12, 0.5, m.trim, 32), 0.5)
  const base = stack.top
  stack.add(prism(radius * 1.05, radius * 1.05, drum, m.cream, 24), drum)
  stack.group.add(ringOfArches(radius * 1.05, base + drum * 0.12, radius * 0.15, drum * 0.74, m, 24))
  stack.add(prism(radius * 1.08, radius * 1.08, radius * 0.13, m.band, 24), radius * 0.13)
  stack.add(domeShell(radius, material), radius * 1.22)
  return stack.add(finial(radius * 0.2, m), 0).group
}

function balcony(radius: number, height: number, m: MosqueMaterials) {
  const stack = new Stack()
  stack.add(prism(radius, radius * 1.38, height * 0.42, m.trim), height * 0.42)
  stack.add(prism(radius * 1.42, radius * 1.42, height * 0.44, m.band, 8, 1), height * 0.44)
  return stack.add(prism(radius * 1.48, radius * 1.48, height * 0.14, m.trim), height * 0.14).group
}

/** Petit pavillon à colonnes sous une coupole bleue. */
function lantern(radius: number, height: number, m: MosqueMaterials) {
  const stack = new Stack()
  const columns = new THREE.Group()
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4
    const column = prism(radius * 0.12, radius * 0.12, height * 0.34, m.trim, 6)
    column.position.set(Math.cos(a) * radius * 0.86, 0, Math.sin(a) * radius * 0.86)
    columns.add(column)
  }
  columns.add(prism(radius * 0.55, radius * 0.55, height * 0.34, m.glass, 8, 2))
  stack.add(columns, height * 0.34)
  stack.add(prism(radius * 1.12, radius * 1.12, height * 0.09, m.band, 8), height * 0.09)
  stack.add(domeShell(radius * 0.86, m.blueDome, 12), radius * 1.02)
  stack.add(prism(radius * 0.26, radius * 0.2, height * 0.05, m.copper, 8), height * 0.05)
  return stack.add(finial(height * 0.09, m), 0).group
}

/** Minaret d'angle, mesuré depuis le sol. */
export function minaret(height: number, radius: number, m: MosqueMaterials) {
  const stack = new Stack()
  const face = radius * 0.77
  const shaft = (bottom: number, top: number, length: number) =>
    stack.add(prism(bottom, top, length, m.panel, 8, Math.round(length / (face * 2))), length)
  shaft(radius * 1.1, radius * 1.04, height * 0.46)
  stack.add(balcony(radius * 1.04, height * 0.055, m), height * 0.055)
  shaft(radius * 0.96, radius * 0.92, height * 0.255)
  stack.add(balcony(radius * 0.96, height * 0.06, m), height * 0.06)
  return stack.add(lantern(radius * 0.86, height * 0.17, m), 0).group
}

/** Lamp Fall : fût crème, chambre blanche en encorbellement et flèche à étages. */
export function lampFall(height: number, m: MosqueMaterials) {
  const stack = new Stack()
  const at = (share: number) => share * height
  stack.add(prism(6.4, 6.4, at(0.17), m.cream), at(0.17))
  stack.add(prism(6.7, 6.7, at(0.012), m.trim), at(0.012))
  stack.add(prism(5.5, 5, at(0.468), m.panel, 8, 9), at(0.468))
  // Baies aveugles à mi-hauteur, puis juste sous la chambre.
  stack.group.add(ringOfArches(5.25, at(0.47), 2.3, 3.4, m))
  stack.group.add(ringOfArches(5.12, at(0.61), 1.7, 2.6, m))
  stack.add(prism(5, 7, at(0.032), m.copper), at(0.032))
  stack.add(prism(7.1, 7.1, at(0.014), m.gold), at(0.014))
  const room = stack.top
  stack.add(prism(6.9, 6.9, at(0.1), m.trim), at(0.1))
  stack.group.add(ringOfArches(6.9, room + at(0.028), 2.2, 4.4, m))
  stack.add(prism(7.1, 8, at(0.012), m.trim), at(0.012))
  stack.add(prism(8, 7.8, at(0.014), m.redBand), at(0.014))
  let radius = 5.7
  for (const share of [0.042, 0.036, 0.032]) {
    const level = stack.top
    stack.add(prism(radius, radius * 0.94, at(share), m.trim), at(share))
    stack.group.add(ringOfArches(radius * 0.99, level + 0.4, radius * 0.34, at(share) * 0.72, m))
    stack.add(prism(radius * 1.12, radius * 0.98, at(0.006), m.redBand), at(0.006))
    radius *= 0.68
  }
  stack.add(domeShell(1.75, m.copper, 8), 2.05)
  return stack.add(finial(1.35, m), 0).group
}

/** Kiosque à coupole bleue du parvis sud. */
export function kiosk(m: MosqueMaterials) {
  const group = new THREE.Group()
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) * Math.PI) / 4
    const column = prism(0.24, 0.2, 3.2, m.cream, 8)
    column.position.set(Math.cos(a) * 2.2, 0, Math.sin(a) * 2.2)
    group.add(column)
  }
  const roof = new Stack()
  roof.top = 3.2
  roof.add(prism(2.65, 2.65, 0.6, m.band, 8), 0.6)
  roof.add(domeShell(2.4, m.blueDome, 8), 2.8)
  roof.add(finial(0.5, m), 0)
  group.add(roof.group)
  return group
}
