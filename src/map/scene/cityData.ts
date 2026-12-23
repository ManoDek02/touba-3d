/** Point en mètres depuis la mosquée : x vers l'est, y vers le nord. */
export type Point = readonly [x: number, y: number]

export interface CityChunk {
  center: Point
  /** Contours au sol, en sens anti-horaire. */
  buildings: Point[][]
  trees: Point[]
  lamps: Point[]
}

export const CHUNK_M = 1000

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
    let cursor = start
    const point = (): Point => [cx * CHUNK_M + data[cursor++] / 10, cy * CHUNK_M + data[cursor++] / 10]
    const points = (length: number) => Array.from({ length }, point)
    return {
      center: [(cx + 0.5) * CHUNK_M, (cy + 0.5) * CHUNK_M],
      buildings: Array.from({ length: buildings }, () => points(data[cursor++])),
      trees: points(trees),
      lamps: points(lamps),
    }
  })
}
