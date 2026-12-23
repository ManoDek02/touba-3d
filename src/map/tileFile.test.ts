import { readFileSync } from 'node:fs'
import { afterEach, expect, it, vi } from 'vitest'
import { AREA } from '../data/area'
import { openTiles, WholeFileSource } from './tileFile'

afterEach(() => vi.unstubAllGlobals())

it('lit la carte chez un hébergeur qui renvoie toujours le fichier entier, en un seul téléchargement', async () => {
  const fetchFile = vi.fn(async () => new Response(readFileSync('public/tiles/touba.pmtiles')))
  vi.stubGlobal('fetch', fetchFile)
  const tiles = openTiles('/tiles/touba.pmtiles')
  const header = await tiles.getHeader()
  expect(header.minLon).toBeCloseTo(AREA.west, 1)
  const n = 2 ** 14
  const y = Math.floor(((1 - Math.asinh(Math.tan((14.8632 * Math.PI) / 180)) / Math.PI) / 2) * n)
  const tile = await tiles.getZxy(14, Math.floor(((-15.8755 + 180) / 360) * n), y)
  expect(tile!.data.byteLength).toBeGreaterThan(1000)
  expect(fetchFile).toHaveBeenCalledTimes(1)
})

it('réessaie après une coupure', async () => {
  const fetchFile = vi.fn().mockRejectedValueOnce(new TypeError('réseau')).mockResolvedValue(new Response('0123456789'))
  vi.stubGlobal('fetch', fetchFile)
  const source = new WholeFileSource('/carte')
  await expect(source.getBytes(0, 2)).rejects.toThrow('réseau')
  expect(new TextDecoder().decode((await source.getBytes(3, 4)).data)).toBe('3456')
})
