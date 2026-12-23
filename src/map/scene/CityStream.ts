import * as THREE from 'three'
import { CHUNK_M, type CityChunk, type Point } from './cityData'

/** Blocs préparés ensemble. Peu nombreux, pour suivre vite un visiteur qui se déplace. */
const BATCH = 4
/** Un bloc n'est libéré qu'un peu plus loin que le rayon : sinon, il clignoterait à la limite. */
const KEEP_MARGIN_M = CHUNK_M * 2
/** Une fois cette distance construite, la ville est présentable : le reste arrive au loin. */
const NEAR_M = 1100

const distance = ([x, y]: Point, [cx, cy]: Point) => Math.hypot(x - cx, y - cy)

/** Construit la ville autour du visiteur, du plus proche au plus lointain, et libère le reste. */
export class CityStream {
  readonly group = new THREE.Group()
  private readonly built = new Map<CityChunk, THREE.Group>()
  private center: Point = [0, 0]
  private radius = 0
  private running = false
  private stopped = false

  private readonly chunks: readonly CityChunk[]
  private readonly build: (chunk: CityChunk) => Promise<THREE.Group>
  private readonly onProgress: (state: 'partial' | 'near' | 'settled') => void

  /** `onProgress` : un lot est construit, les alentours immédiats sont prêts, ou tout l'est. */
  constructor(chunks: readonly CityChunk[], build: (chunk: CityChunk) => Promise<THREE.Group>, onProgress: CityStream['onProgress']) {
    this.chunks = chunks
    this.build = build
    this.onProgress = onProgress
  }

  get size() {
    return this.built.size
  }

  /** À appeler à chaque image : ne fait rien tant que la vue a peu bougé. */
  moveTo(center: Point, radius: number) {
    const moved = distance(center, this.center) > CHUNK_M / 4
    if (!moved && Math.abs(radius - this.radius) < CHUNK_M / 2) return
    this.center = center
    this.radius = radius
    this.run().catch((error: unknown) => {
      this.running = false
      console.warn('Une partie de la ville n’a pas pu être construite.', error)
    })
  }

  /** Les blocs manquants les plus proches. */
  private next(): CityChunk[] {
    return this.chunks
      .filter((chunk) => !this.built.has(chunk) && distance(chunk.center, this.center) < this.radius)
      .sort((a, b) => distance(a.center, this.center) - distance(b.center, this.center))
      .slice(0, BATCH)
  }

  private release() {
    for (const [chunk, group] of this.built) {
      if (distance(chunk.center, this.center) < this.radius + KEEP_MARGIN_M) continue
      this.group.remove(group)
      disposeChunk(group)
      this.built.delete(chunk)
    }
  }

  private async run() {
    if (this.running) return
    this.running = true
    // La vue peut bouger pendant l'attente : chaque lot repart de la nouvelle position.
    for (let batch = this.next(); batch.length > 0; batch = this.next()) {
      const groups = await Promise.all(batch.map(this.build))
      if (this.stopped) {
        groups.forEach(disposeChunk)
        return
      }
      batch.forEach((chunk, i) => this.built.set(chunk, groups[i]))
      this.group.add(...groups)
      const [nearest] = this.next()
      this.onProgress(nearest && distance(nearest.center, this.center) < NEAR_M ? 'partial' : 'near')
    }
    this.running = false
    this.release()
    this.onProgress('settled')
  }

  stop() {
    this.stopped = true
  }
}

/** Les arbres partagent leur géométrie entre blocs : seule leur liste de positions est libérée. */
function disposeChunk(group: THREE.Group) {
  for (const object of group.children) {
    if (object instanceof THREE.InstancedMesh) object.dispose()
    else if (object instanceof THREE.Mesh) object.geometry.dispose()
  }
}
