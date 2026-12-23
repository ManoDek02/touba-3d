import { describe, expect, it } from 'vitest'
import { distanceMeters, formatDistance, formatWalk, fromLocal, toLocal, type LngLat } from './geo'

const origin: LngLat = [-15.87555, 14.8632]

describe('distanceMeters', () => {
  it('vaut environ 111 km pour un degré de latitude', () => {
    expect(distanceMeters([0, 0], [0, 1])).toBeCloseTo(111_195, -2)
  })
  it('est nulle pour deux points identiques', () => {
    expect(distanceMeters(origin, origin)).toBe(0)
  })
})

describe('repère local', () => {
  it('fait l’aller-retour sans perte', () => {
    const point = fromLocal([40, -25], origin, 0.33)
    const [x, y] = toLocal(point, origin, 0.33)
    expect(x).toBeCloseTo(40, 6)
    expect(y).toBeCloseTo(-25, 6)
  })
  it('place l’axe x vers l’est et y vers le nord sans rotation', () => {
    const [lng, lat] = fromLocal([10, 20], origin)
    expect(lng).toBeGreaterThan(origin[0])
    expect(lat).toBeGreaterThan(origin[1])
  })
})

it('formate les distances en français', () => {
  expect(formatDistance(247)).toBe('250 m')
  expect(formatDistance(3640)).toBe('3,6 km')
})

it('formate les durées de marche', () => {
  expect(formatWalk(10)).toBe('1 min')
  expect(formatWalk(750)).toBe('10 min')
  expect(formatWalk(4875)).toBe('1 h 05')
})
