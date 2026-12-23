import * as THREE from 'three'
import {
  LAMP_FALL_LOCAL,
  MAUSOLEUM_LOCAL,
  MOSQUE_ANGLE,
  MOSQUE_FOOTPRINT,
  MOSQUE_ORIGIN,
} from '../../data/mosque'
import { toLocal, type LocalPoint } from '../../domain/geo'
import type { Theme } from '../../state/store'

const WALL_HEIGHT = 11
const ROOF = WALL_HEIGHT

function createMaterials(theme: Theme) {
  const night = theme === 'night'
  const std = (color: string, options: THREE.MeshStandardMaterialParameters = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness: 0.75, ...options })
  const glow = night ? { emissive: '#ffb454', emissiveIntensity: 1.6 } : {}
  return {
    wall: std('#e2b9a0', night ? { emissive: '#7a4a2c', emissiveIntensity: 0.35 } : {}),
    trim: std('#f4e8d6', night ? { emissive: '#8a6a45', emissiveIntensity: 0.35 } : {}),
    tower: std('#efe0c6', night ? { emissive: '#8a6236', emissiveIntensity: 0.4 } : {}),
    blue: std('#2f45b8', { roughness: 0.35, metalness: 0.15 }),
    green: std('#2f8a57', { roughness: 0.35, metalness: 0.15 }),
    gold: std('#d8a63a', { roughness: 0.3, metalness: 0.7 }),
    opening: std(night ? '#ffcf87' : '#4a3a33', glow),
  }
}
type Materials = ReturnType<typeof createMaterials>

/** Pose un objet dans le repère du plan (x : qibla, y : nord) à une altitude donnée. */
function place<T extends THREE.Object3D>(object: T, [x, y]: LocalPoint, altitude = 0): T {
  object.position.set(x, altitude, -y)
  return object
}

function prism(bottom: number, top: number, height: number, material: THREE.Material, sides = 8) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(top, bottom, height, sides), material)
  mesh.geometry.translate(0, height / 2, 0)
  return mesh
}

function dome(radius: number, material: THREE.Material, m: Materials) {
  const group = new THREE.Group()
  group.add(prism(radius * 1.04, radius * 1.04, radius * 0.22, m.trim, 32))
  const cap = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2),
    material,
  )
  cap.position.y = radius * 0.22
  const spire = prism(radius * 0.05, radius * 0.01, radius * 0.45, m.gold)
  spire.position.y = radius * 1.2
  group.add(cap, spire)
  return group
}

/** Couronne d'ouvertures autour d'un fût octogonal. */
function openings(radius: number, altitude: number, size: number, m: Materials) {
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(size, size * 1.7, 0.3), m.opening, 8)
  const dummy = new THREE.Object3D()
  for (let i = 0; i < 8; i++) {
    const angle = ((i + 0.5) * Math.PI) / 4
    const apothem = radius * Math.cos(Math.PI / 8) + 0.08
    dummy.position.set(Math.sin(angle) * apothem, altitude, Math.cos(angle) * apothem)
    dummy.rotation.y = angle
    dummy.updateMatrix()
    mesh.setMatrixAt(i, dummy.matrix)
  }
  return mesh
}

/** Minaret octogonal : fût, balcon, lanterne et petite coupole bleue. */
function minaret(height: number, radius: number, m: Materials) {
  const group = new THREE.Group()
  const shaft = height * 0.76
  const add = (mesh: THREE.Object3D, y: number) => {
    mesh.position.y = y
    group.add(mesh)
  }
  add(prism(radius * 1.12, radius, shaft, m.tower), 0)
  add(prism(radius, radius * 1.4, height * 0.05, m.trim), shaft)
  add(prism(radius * 1.4, radius * 1.4, height * 0.04, m.trim), shaft + height * 0.05)
  add(prism(radius * 0.62, radius * 0.58, height * 0.07, m.tower), shaft + height * 0.09)
  add(dome(radius * 0.6, m.blue, m), shaft + height * 0.15)
  group.add(openings(radius * 1.04, shaft * 0.55, radius * 0.3, m))
  group.add(openings(radius * 1.02, shaft * 0.85, radius * 0.3, m))
  return group
}

/** Lamp Fall : fût élancé, chambre en encorbellement et flèche à étages. */
function lampFall(height: number, m: Materials) {
  const group = new THREE.Group()
  const add = (mesh: THREE.Object3D, y: number) => {
    mesh.position.y = height * y
    group.add(mesh)
  }
  add(prism(5.4, 4.8, height * 0.66, m.tower), 0)
  add(prism(4.8, 6.6, height * 0.03, m.gold), 0.66)
  add(prism(6.6, 6.6, height * 0.11, m.trim), 0.69)
  add(prism(7.2, 7.2, height * 0.012, m.gold), 0.8)
  add(prism(5, 4.2, height * 0.05, m.trim), 0.812)
  add(prism(3.6, 3, height * 0.045, m.trim), 0.862)
  add(prism(2.2, 1.8, height * 0.035, m.trim), 0.907)
  add(dome(1.8, m.gold, m), 0.942)
  group.add(openings(4.95, height * 0.46, 1.6, m))
  group.add(openings(4.85, height * 0.62, 1.2, m))
  group.add(openings(6.6, height * 0.745, 1.8, m))
  return group
}

/** Répartit des éléments identiques le long du contour, tournés vers l'extérieur. */
function alongWalls(
  outline: readonly LocalPoint[],
  spacing: number,
  altitude: number,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
) {
  const matrices: THREE.Matrix4[] = []
  const dummy = new THREE.Object3D()
  outline.forEach(([x1, y1], i) => {
    const [x2, y2] = outline[(i + 1) % outline.length]
    const length = Math.hypot(x2 - x1, y2 - y1)
    const count = Math.floor(length / spacing)
    for (let k = 0; k < count; k++) {
      const t = (k + 0.5) / count
      place(dummy, [x1 + (x2 - x1) * t, y1 + (y2 - y1) * t], altitude)
      dummy.rotation.y = Math.atan2(y2 - y1, x2 - x1)
      dummy.updateMatrix()
      matrices.push(dummy.matrix.clone())
    }
  })
  const mesh = new THREE.InstancedMesh(geometry, material, matrices.length)
  matrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix))
  return mesh
}

/** Porte ou fenêtre en arc, centrée sur l'épaisseur du mur. */
function archGeometry(width: number, height: number, depth: number) {
  const r = width / 2
  const shape = new THREE.Shape()
  shape.moveTo(-r, 0)
  shape.lineTo(r, 0)
  shape.lineTo(r, height - r)
  shape.absarc(0, height - r, r, 0, Math.PI, false)
  shape.closePath()
  return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 8 })
    .translate(0, 0, -depth / 2)
}

/**
 * Modèle stylisé de la Grande Mosquée. Le contour vient d'OpenStreetMap ;
 * minarets et coupoles sont placés d'après photos.
 * Unités : mètres. Axes : x est, y haut, z sud.
 */
export function buildMosque(theme: Theme): THREE.Group {
  const m = createMaterials(theme)
  const mosque = new THREE.Group()
  const outline = MOSQUE_FOOTPRINT.map((p) => toLocal(p, MOSQUE_ORIGIN, MOSQUE_ANGLE))

  const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)))
  const walls = new THREE.Mesh(
    new THREE.ExtrudeGeometry(shape, { depth: WALL_HEIGHT, bevelEnabled: false }).rotateX(-Math.PI / 2),
    m.wall,
  )
  mosque.add(walls)
  mosque.add(alongWalls(outline, 5, 1, archGeometry(2.8, 6.2, 0.5), m.opening))
  mosque.add(alongWalls(outline, 1.8, ROOF + 0.6, new THREE.BoxGeometry(1, 1.2, 0.7), m.trim))

  mosque.add(place(dome(10, m.blue, m), [25, 0], ROOF))
  mosque.add(place(dome(8, m.blue, m), [20, -19], ROOF))
  mosque.add(place(dome(8, m.green, m), [14, 18], ROOF))
  mosque.add(place(dome(4.6, m.green, m), MAUSOLEUM_LOCAL, ROOF))

  for (const corner of [[38, 27], [38, -27], [-36, 27], [-36, -27]] as const) {
    mosque.add(place(minaret(66, 3.6, m), corner))
  }
  // Les deux minarets ajoutés en 2013 : hauteur et position approximatives.
  for (const extra of [[-62, 36], [-62, -36]] as const) {
    mosque.add(place(minaret(66, 3.8, m), extra))
  }
  mosque.add(place(lampFall(86.8, m), LAMP_FALL_LOCAL))

  mosque.rotation.y = MOSQUE_ANGLE
  return mosque
}
