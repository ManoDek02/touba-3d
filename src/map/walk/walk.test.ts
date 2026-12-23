import { describe, expect, it } from 'vitest'
import type { LocalPoint } from '../../domain/geo'
import { canStand, START, walk } from './area'
import { phoneLook, turn } from './look'

describe('le parvis', () => {
  it('laisse démarrer la promenade et ferme les bâtiments', () => {
    expect(canStand(START)).toBe(true)
    const closed: LocalPoint[] = [[0, 0], [-87, 0], [67, 23], [38, 27], [27, -42], [200, 0]]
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
    expect(reached(([x, y]) => x < -50 && Math.abs(y) < 30), 'cour des galeries').toBe(true)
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
