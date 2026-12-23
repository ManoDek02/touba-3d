/** Point en mètres depuis la mosquée : x vers l'est, y vers le nord. */
export type Point = readonly [x: number, y: number]

export interface CityChunk {
  center: Point
  lamps: Point[]
  /** Lit le détail du bloc à la demande : garder toute la ville en mémoire serait trop lourd. */
  read: () => {
    /** Contours au sol, en sens anti-horaire. */
    buildings: Point[][]
    trees: Point[]
  }
}

export const CHUNK_M = 500

/**
 * Lit public/data/city.bin, produit par scripts/build-city.mjs.
 * En-tête (entiers 32 bits) : nombre de blocs puis, par bloc, sa case x et y, le
 * début de ses données, et ses nombres de bâtiments, d'arbres et de lampadaires.
 * Données (entiers 16 bits) : décimètres depuis le coin du bloc. Chaque bâtiment
 * est précédé de son nombre de points.
 */
export function decodeCity(buffer: ArrayBuffer): CityChunk[] {
  const count = new Int32Array(buffer, 0, 1)[0]
  const headerLength = 1 + count * 6
  const header = new Int32Array(buffer, 0, headerLength)
  const data = new Int16Array(buffer, headerLength * 4)
  return Array.from({ length: count }, (_, i) => {
    const [cx, cy, start, buildings, trees, lamps] = header.subarray(1 + i * 6, 7 + i * 6)
    const reader = (from: number) => {
      let cursor = from
      const point = (): Point => [cx * CHUNK_M + data[cursor++] / 10, cy * CHUNK_M + data[cursor++] / 10]
      const points = (length: number) => Array.from({ length }, point)
      return { points, ring: () => points(data[cursor++]) }
    }
    // Les lampadaires ferment le bloc : ils s'arrêtent où commence le suivant.
    const end = i + 1 < count ? header[1 + (i + 1) * 6 + 2] : data.length
    return {
      center: [(cx + 0.5) * CHUNK_M, (cy + 0.5) * CHUNK_M],
      lamps: reader(end - lamps * 2).points(lamps),
      read: () => {
        const { points, ring } = reader(start)
        return { buildings: Array.from({ length: buildings }, ring), trees: points(trees) }
      },
    }
  })
}
