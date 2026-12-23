import { describe, expect, it } from 'vitest'
import { AREA } from '../data/area'
import { PLACES } from '../data/places'
import { distanceMeters } from './geo'
import { decodePosition, encodePosition, formatCode } from './meetingCode'
import { cleanName, isPast, meetingLink, NO_POINTS, parseMeetingHash, parsePoints } from './personalPoint'

const LAMP_FALL = PLACES.find((place) => place.id === 'lamp-fall')!.position

describe('code de rendez-vous', () => {
  it.each(PLACES.filter((p) => p.position[0] > AREA.west).map((p) => [p.id, p.position] as const))('retrouve %s à 3 m près', (_id, position) => {
    expect(distanceMeters(position, decodePosition(encodePosition(position))!)).toBeLessThan(3)
  })
  it('fonctionne jusqu’aux bords de la carte et refuse le reste', () => {
    for (const corner of [[AREA.west, AREA.south], [AREA.east, AREA.north]] as const) {
      expect(distanceMeters(corner, decodePosition(encodePosition(corner))!)).toBeLessThan(3)
    }
    expect(() => encodePosition([-17.44, 14.69])).toThrow(RangeError)
  })
  it('accepte minuscules, espaces et tirets', () => {
    const code = encodePosition(LAMP_FALL)
    expect(decodePosition(formatCode(code).toLowerCase())).toEqual(decodePosition(code))
    expect(decodePosition(`${code.slice(0, 3)}-${code.slice(3)}`)).toEqual(decodePosition(code))
  })
  it('repère toute lettre fausse et toute inversion de voisines', () => {
    const code = encodePosition(LAMP_FALL)
    for (let i = 0; i < code.length; i++) {
      for (const char of '23456789ABCDEFGHJKMNPQRSTUVWXYZ') {
        if (char !== code[i]) expect(decodePosition(code.slice(0, i) + char + code.slice(i + 1))).toBeNull()
      }
      const swapped = code.slice(0, i) + (code[i + 1] ?? '') + code[i] + code.slice(i + 2)
      if (swapped !== code) expect(decodePosition(swapped)).toBeNull()
    }
    for (const bad of ['', 'ABC', 'ABC0EF', `${code}2`]) expect(decodePosition(bad)).toBeNull()
  })
})

describe('lien de rendez-vous', () => {
  it('transporte le lieu, le nom et l’heure, uniquement après le #', () => {
    const link = meetingLink({ position: LAMP_FALL, name: 'Chez Awa & Modou #2', when: '2027-07-25T16:30' }, 'https://exemple.test/app/#vieux')
    expect(link.split('#')[0]).toBe('https://exemple.test/app/')
    const meeting = parseMeetingHash(new URL(link).hash)
    expect(meeting).toMatchObject({ name: 'Chez Awa & Modou #2', when: '2027-07-25T16:30' })
  })
  it('se méfie de ce qu’il reçoit', () => {
    const code = encodePosition(LAMP_FALL)
    expect(parseMeetingHash('')).toBeNull()
    expect(parseMeetingHash('#autre=1')).toBeNull()
    expect(parseMeetingHash('#rdv=ZZZZZZ')).toBe('invalid')
    expect(parseMeetingHash(`#rdv=${code}&quand=demain&nom=${'a'.repeat(500)}`)).toMatchObject({ when: undefined, name: 'a'.repeat(40) })
    expect(parseMeetingHash(`#rdv=${code}&nom=%20`)).toMatchObject({ name: 'Notre rendez-vous' })
  })
})

describe('sauvegarde', () => {
  it('relit ce qui a été écrit', () => {
    const points = { retour: { position: LAMP_FALL, name: 'Mon car', when: undefined }, rdv: null }
    expect(parsePoints(JSON.stringify(points))).toEqual(points)
  })
  it('ignore un repère abîmé sans perdre l’autre', () => {
    const json = JSON.stringify({ retour: { position: ['x', 1] }, rdv: { position: LAMP_FALL, name: 'Ici' } })
    expect(parsePoints(json)).toMatchObject({ retour: null, rdv: { name: 'Ici' } })
    for (const bad of [null, '', '{', '3', 'null']) expect(parsePoints(bad)).toEqual(NO_POINTS)
  })
})

it('nettoie les noms et juge les heures passées', () => {
  expect(cleanName('  Mon \n car ', 'retour')).toBe('Mon car')
  expect(isPast('2027-07-25T16:30', new Date('2027-07-25T17:00Z'))).toBe(false)
  expect(isPast('2027-07-25T16:30', new Date('2027-07-25T17:31Z'))).toBe(true)
})
