import { decodeCity, type CityChunk } from './cityData'
import type { ChunkContent, FromCityWorker, ToCityWorker } from './cityWorker'

export interface City {
  chunks: readonly CityChunk[]
  /** Prépare un bloc sur un second fil, pour ne jamais figer l'affichage. */
  build: (chunk: CityChunk) => Promise<ChunkContent>
}

interface Request {
  resolve: (content: ChunkContent) => void
  reject: (error: Error) => void
}

async function load(): Promise<City> {
  const response = await fetch(`${import.meta.env.BASE_URL}data/city.bin`)
  if (!response.ok) throw new Error(`city.bin : ${response.status}`)
  const file = await response.arrayBuffer()
  const chunks = decodeCity(file)
  const indexOf = new Map(chunks.map((chunk, index) => [chunk, index]))

  const worker = new Worker(new URL('./cityWorker.ts', import.meta.url), { type: 'module' })
  const send = (message: ToCityWorker) => worker.postMessage(message)
  const waiting = new Map<number, Request>()
  worker.onmessage = ({ data }: MessageEvent<FromCityWorker>) => {
    const request = waiting.get(data.index)
    waiting.delete(data.index)
    if ('error' in data) request?.reject(new Error(data.error))
    else request?.resolve(data)
  }
  worker.onerror = ({ message }) => {
    for (const { reject } of waiting.values()) reject(new Error(message))
    waiting.clear()
  }
  send(file)

  return {
    chunks,
    build(chunk) {
      const index = indexOf.get(chunk)!
      return new Promise((resolve, reject) => {
        waiting.set(index, { resolve, reject })
        send(index)
      })
    },
  }
}

let cityRequest: Promise<City> | null = null

export function loadCity(): Promise<City> {
  cityRequest ??= load().catch((error: unknown) => {
    cityRequest = null // Permet de réessayer.
    throw error
  })
  return cityRequest
}
