/// <reference lib="webworker" />
import { buildingArrays, type BuildingArrays } from './buildingGeometry'
import { decodeCity, type CityChunk, type Point } from './cityData'

/** Le contenu de city.bin d'abord, puis le numéro de chaque bloc à construire. */
export type ToCityWorker = ArrayBuffer | number
export interface ChunkContent {
  /** Absent si le bloc n'a que des arbres. */
  buildings: BuildingArrays | null
  trees: Point[]
}
export type FromCityWorker = { index: number } & (ChunkContent | { error: string })

declare const self: DedicatedWorkerGlobalScope
let chunks: CityChunk[] = []

self.onmessage = ({ data }: MessageEvent<ToCityWorker>) => {
  if (typeof data !== 'number') {
    chunks = decodeCity(data)
    return
  }
  try {
    const { buildings: rings, trees } = chunks[data].read()
    const buildings = rings.length > 0 ? buildingArrays(rings) : null
    const { position, normal, wall, kind, index } = buildings ?? {}
    const parts = [position, normal, wall, kind, index].flatMap((array) => (array ? [array.buffer] : []))
    self.postMessage({ index: data, buildings, trees } satisfies FromCityWorker, parts)
  } catch (error) {
    self.postMessage({ index: data, error: String(error) } satisfies FromCityWorker)
  }
}
