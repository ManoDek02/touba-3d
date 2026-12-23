import * as THREE from 'three'
import { CHUNK_M, type CityChunk, type Point } from './cityData'

/** Temps accordé à la construction entre deux images. */
const BUILD_BUDGET_MS = 6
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
  private readonly build: (chunk: CityChunk) => THREE.Group
  private readonly onProgress: (state: 'partial' | 'near' | 'settled') => void

  /** `onProgress` : un lot est construit, les alentours immédiats sont prêts, ou tout l'est. */
  constructor(chunks: readonly CityChunk[], build: (chunk: CityChunk) => THREE.Group, onProgress: CityStream['onProgress']) {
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
    void this.run()
  }

  private next(): CityChunk | undefined {
    let best: CityChunk | undefined
    let shortest = this.radius
    for (const chunk of this.chunks) {
      const d = distance(chunk.center, this.center)
      if (d < shortest && !this.built.has(chunk)) [best, shortest] = [chunk, d]
    }
    return best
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
    for (let chunk = this.next(); chunk && !this.stopped; chunk = this.next()) {
      const start = performance.now()
      for (; chunk && performance.now() - start < BUILD_BUDGET_MS; chunk = this.next()) {
        const group = this.build(chunk)
        this.built.set(chunk, group)
        this.group.add(group)
      }
      this.onProgress(chunk && distance(chunk.center, this.center) < NEAR_M ? 'partial' : 'near')
      // La vue peut bouger pendant cette pause : le tour suivant repart de la nouvelle position.
      await new Promise((resolve) => setTimeout(resolve))
    }
    this.running = false
    if (this.stopped) return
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
