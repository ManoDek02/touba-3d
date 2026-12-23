import { describe, expect, it } from 'vitest'
import type { LocalPoint } from '../../domain/geo'
import { readFileSync } from 'node:fs'
import { MOSQUE_ANGLE } from '../../data/mosque'
import { decodeCity } from '../scene/cityData'
import { gather, spotOf, stroll } from '../scene/life/crowd'
import { EDGE_PALMS, STALLS, VEHICLES } from '../scene/life/layout'
import { driverAt, fleet } from '../scene/life/traffic'
import { isInside } from '../scene/mosque/esplanade'
import { canStand, START, walk } from './area'
import { phoneLook, turn } from './look'
import { isFootfall, loudness } from './sound'

describe('le parvis', () => {
  it('laisse démarrer la promenade et ferme les bâtiments', () => {
    expect(canStand(START)).toBe(true)
    const closed: LocalPoint[] = [[0, 0], [-87, 0], [67, 23], [38, 27], [27, -42], [200, 0], STALLS[0], VEHICLES[0].at]
    for (const point of closed) expect(canStand(point), String(point)).toBe(false)
  })
  it('fait glisser le long d’un mur, sans jamais le traverser', () => {
    let spot = START
    for (let i = 0; i < 2000; i++) {
      spot = walk(spot, [-0.1, 0.07])
      expect(canStand(spot)).toBe(true)
    }
    expect(Math.hypot(spot[0] - START[0], spot[1] - START[1])).toBeGreaterThan(15)
  })
  it('permet de faire le tour depuis le départ', () => {
    // Parcourt tout ce qui est accessible, mètre par mètre.
    const seen = new Set<string>()
    const queue: LocalPoint[] = [START]
    for (let spot = queue.pop(); spot; spot = queue.pop()) {
      if (seen.has(String(spot)) || !canStand(spot)) continue
      seen.add(String(spot))
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) queue.push([spot[0] + dx, spot[1] + dy])
    }
    const reached = (test: (p: number[]) => boolean) => [...seen].some((key) => test(key.split(',').map(Number)))
    expect(reached(([x, y]) => x > 55 && y > 40), 'nord-est').toBe(true)
    expect(reached(([x, y]) => x > -79 && x < -50 && Math.abs(y) < 20), 'cour des galeries').toBe(true)
  })
})

describe('les abords', () => {
  const file = readFileSync('public/data/city.bin')
  const [cos, sin] = [Math.cos(MOSQUE_ANGLE), Math.sin(MOSQUE_ANGLE)]
  const houses = decodeCity(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer)
    .filter(({ center }) => Math.hypot(...center) < 900)
    .flatMap((chunk) => chunk.read().buildings)
    .map((ring) => ring.map(([x, y]): LocalPoint => [x * cos + y * sin, y * cos - x * sin]))
    .filter((ring) => ring.some(([x, y]) => Math.abs(x) < 140 && Math.abs(y) < 120))

  it('ne placent rien, ni personne, dans une vraie maison', () => {
    expect(houses.length).toBeGreaterThan(10)
    const spots: LocalPoint[] = [...EDGE_PALMS, ...STALLS, ...VEHICLES.map(({ at }) => at)]
    for (let travelled = 0; travelled < 1500; travelled += 4) for (const driver of fleet().slice(0, 2)) spots.push(driverAt({ ...driver, travelled }).at)
    for (let x = -100; x <= 102; x += 2) for (let y = -84; y <= 86; y += 2) if (canStand([x, y])) spots.push([x, y])
    // La ville réelle a un petit bâtiment sur le parvis lui-même : on le garde à part.
    const outside = houses.filter((ring) => !ring.some(([x, y]) => x > 15 && x < 50 && y > 40 && y < 60))
    for (const spot of spots) expect(outside.some((ring) => isInside(spot, ring)), String(spot)).toBe(false)
  })
  it('gardent une foule qui marche sans traverser les murs', () => {
    const { people } = gather(1)
    expect(people.length).toBeGreaterThan(180)
    for (let i = 0; i < 60; i++) {
      stroll(people, 1, [1000, 1000])
      // Frôler un obstacle de quelques centimètres ne se voit pas : `canStand` garde déjà une marge.
      const isNearlyClear = ([x, y]: LocalPoint) =>
        [[0, 0], [0.05, 0], [-0.05, 0], [0, 0.05], [0, -0.05]].some(([dx, dy]) => canStand([x + dx, y + dy]))
      for (const { at, route } of people) if (route) expect(isNearlyClear(at), String(at)).toBe(true)
    }
  })
  it('ne font marcher personne sur les nattes', () => {
    const { people, mats } = gather(1)
    expect(mats.length).toBeGreaterThan(8)
    for (let i = 0; i < 60; i++) {
      stroll(people, 1, [1000, 1000])
      for (const { at, pose } of people) {
        if (pose !== 'seated') expect(mats.every((mat) => Math.hypot(at[0] - mat.at[0], at[1] - mat.at[1]) > 2.4), String(at)).toBe(true)
      }
    }
  })
  it('laissent passer le visiteur, puis reprennent leur place', () => {
    const { people } = gather(0.3)
    const person = people.find(({ pose, at: [x, y] }) => pose === 'standing' && canStand([x + 2.5, y]) && canStand([x + 1, y]))!
    const visitor: LocalPoint = [person.at[0] - 0.4, person.at[1]]
    for (let i = 0; i < 20; i++) stroll(people, 0.1, visitor)
    expect(Math.hypot(spotOf(person)[0] - visitor[0], spotOf(person)[1] - visitor[1])).toBeCloseTo(2, 1)
    for (let i = 0; i < 20; i++) stroll(people, 0.1, [1000, 1000])
    expect(Math.hypot(...person.aside)).toBeLessThan(0.05)
  })
})

describe('la circulation', () => {
  it('suit la rue sans toucher le parvis ni ses étals', () => {
    for (const driver of fleet()) {
      for (let meters = 0; meters < 1500; meters += 5) {
        const { at } = driverAt({ ...driver, travelled: meters })
        expect(canStand(at), String(at)).toBe(false)
        for (const [x, y] of STALLS) expect(Math.hypot(at[0] - x, at[1] - y)).toBeGreaterThan(5)
      }
    }
  })
  it('garde ses distances', () => {
    const drivers = fleet()
    for (let i = 0; i < 400; i++) {
      for (const driver of drivers) driver.travelled += driver.speed
      const spots = drivers.map(driverAt).filter(({ size }) => size === 1)
      spots.forEach(({ at: a }, k) => {
        for (const { at: b } of spots.slice(k + 1)) expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeGreaterThan(2.5)
      })
    }
  })
})

describe('le son', () => {
  it('compte un pas par enjambée', () => {
    let steps = 0
    for (let i = 0; i < 1000; i++) if (isFootfall(i * 0.01, (i + 1) * 0.01)) steps++
    expect(steps).toBe(12)
  })
  it('monte près des gens et reste borné', () => {
    expect(loudness([0, 0], [[100, 0]], 5, 1)).toBeLessThan(0.01)
    expect(loudness([0, 0], [[1, 0]], 5, 1)).toBeGreaterThan(0.9)
    expect(loudness([0, 0], new Array(50).fill([1, 0]), 5, 1)).toBe(1)
  })
})

describe('phoneLook', () => {
  it('suit le téléphone tenu droit, en portrait ou en paysage', () => {
    expect(phoneLook(0, 90, 0).bearing).toBeCloseTo(0)
    expect(phoneLook(0, 90, 0).elevation).toBeCloseTo(0)
    expect(phoneLook(270, 90, 0).bearing).toBeCloseTo(90)
    expect(phoneLook(0, 120, 0).elevation).toBeCloseTo(30)
    expect(phoneLook(0, 0, -90).elevation).toBeCloseTo(0)
  })
  it('passe par le nord sans faire un tour complet', () => {
    expect(turn(350, 10)).toBe(20)
    expect(turn(10, 350)).toBe(-20)
  })
})
