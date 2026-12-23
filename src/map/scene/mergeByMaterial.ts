import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/** Une copie de la géométrie par exemplaire, exprimée dans le repère de `root`. */
function bake(mesh: THREE.Mesh, toRoot: THREE.Matrix4): THREE.BufferGeometry[] {
  const source = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry
  const plain = new THREE.BufferGeometry()
  for (const name of ['position', 'normal', 'uv']) plain.setAttribute(name, source.getAttribute(name))
  const local = new THREE.Matrix4().multiplyMatrices(toRoot, mesh.matrixWorld)
  if (!(mesh instanceof THREE.InstancedMesh)) return [plain.clone().applyMatrix4(local)]
  return Array.from({ length: mesh.count }, (_, i) => {
    const matrix = new THREE.Matrix4()
    mesh.getMatrixAt(i, matrix)
    return plain.clone().applyMatrix4(matrix.premultiply(local))
  })
}

/**
 * Réduit un modèle fixe à un objet par matériau : quelques appels de dessin au
 * lieu de plusieurs centaines. Les objets à plusieurs matériaux ou à couleurs
 * individuelles sont conservés tels quels.
 */
export function mergeByMaterial(root: THREE.Group): THREE.Group {
  root.updateMatrixWorld(true)
  const toRoot = root.matrixWorld.clone().invert()
  const buckets = new Map<THREE.Material, THREE.BufferGeometry[]>()
  const kept: THREE.Mesh[] = []
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return
    if (Array.isArray(object.material) || (object instanceof THREE.InstancedMesh && object.instanceColor)) {
      kept.push(object)
      return
    }
    const bucket = buckets.get(object.material) ?? []
    bucket.push(...bake(object, toRoot))
    buckets.set(object.material, bucket)
    object.geometry.dispose()
  })
  const merged = new THREE.Group()
  for (const object of kept) merged.attach(object)
  for (const [material, geometries] of buckets) merged.add(new THREE.Mesh(mergeGeometries(geometries), material))
  return merged
}
