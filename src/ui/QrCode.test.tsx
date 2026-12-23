import jsQR from 'jsqr'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { PLACES } from '../data/places'
import { meetingLink } from '../domain/personalPoint'
import { QrCode } from './QrCode'

it('dessine un QR code qu’un lecteur sait relire', () => {
  const link = meetingLink({ position: PLACES[0].position, name: 'Chez Awa, côté bibliothèque', when: '2027-07-25T16:30' }, 'https://exemple.test/')
  const svg = renderToStaticMarkup(<QrCode text={link} label="QR" />)
  const size = Number(/viewBox="0 0 (\d+)/.exec(svg)![1])
  const scale = 4
  const width = size * scale
  const pixels = new Uint8ClampedArray(width * width * 4).fill(255)
  for (const [, x, y] of svg.matchAll(/M(\d+) (\d+)h1v1h-1z/g)) {
    for (let i = 0; i < scale * scale; i++) {
      const at = ((Number(y) * scale + Math.floor(i / scale)) * width + Number(x) * scale + (i % scale)) * 4
      pixels.fill(0, at, at + 3)
    }
  }
  expect(jsQR(pixels, width, width)?.data).toBe(link)
})
