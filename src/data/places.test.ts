import { describe, expect, it } from 'vitest'
import { distanceMeters, toLocal } from '../domain/geo'
import { filterPlaces } from '../domain/place'
import { isInArea } from './area'
import { MOSQUE_ANGLE, MOSQUE_FOOTPRINT, MOSQUE_ORIGIN } from './mosque'
import { PLACES } from './places'

describe('catalogue des lieux', () => {
  it('a des identifiants uniques', () => {
    expect(new Set(PLACES.map((p) => p.id)).size).toBe(PLACES.length)
  })
  it.each(PLACES.map((p) => [p.id, p] as const))('%s est à Touba et sourcé', (_id, place) => {
    expect(distanceMeters(MOSQUE_ORIGIN, place.position)).toBeLessThan(8000)
    expect(isInArea(place.position)).toBe(true)
    expect(place.sources.length).toBeGreaterThan(0)
  })
})

describe('filterPlaces', () => {
  it('ignore les accents et la casse', () => {
    expect(filterPlaces(PLACES, 'HOPITAL', null).map((p) => p.id)).toEqual(['hopital-matlaboul-fawzaini'])
  })
  it('combine recherche et catégorie', () => {
    expect(filterPlaces(PLACES, 'mosquee', 'sante').map((p) => p.id)).toEqual(['pharmacie-mosquee'])
  })
})

it('l’angle choisi aligne bien le grand mur nord de la mosquée', () => {
  const [, y1] = toLocal(MOSQUE_FOOTPRINT[2], MOSQUE_ORIGIN, MOSQUE_ANGLE)
  const [, y2] = toLocal(MOSQUE_FOOTPRINT[3], MOSQUE_ORIGIN, MOSQUE_ANGLE)
  expect(Math.abs(y1 - y2)).toBeLessThan(1)
})
