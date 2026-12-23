import { expect, it } from 'vitest'
import { sliceResponse } from './byteRange'

const file = new Blob(['0123456789'])

it.each([
  ['bytes=0-3', '0123', 'bytes 0-3/10'],
  ['bytes=4-4', '4', 'bytes 4-4/10'],
  ['bytes=7-', '789', 'bytes 7-9/10'],
  ['bytes=-2', '89', 'bytes 8-9/10'],
  // Le lecteur de carte demande d'emblée 16 Ko, même si le fichier est plus court.
  ['bytes=0-16383', '0123456789', 'bytes 0-9/10'],
])('%s', async (range, text, header) => {
  const response = sliceResponse(file, range, 'application/octet-stream')
  expect(response.status).toBe(206)
  expect(response.headers.get('Content-Range')).toBe(header)
  expect(await response.text()).toBe(text)
})

it.each(['bytes=10-12', 'bytes=5-2', 'bytes=-', 'bytes=-0', 'lignes=1-2', 'bytes=0-1,4-5'])('refuse %s', (range) => {
  expect(sliceResponse(file, range, '').status).toBe(416)
})
