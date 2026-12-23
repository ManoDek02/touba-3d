import { describe, expect, it } from 'vitest'
import { moodAt } from './mood'
import { guessQuality } from './quality'

describe('moodAt', () => {
  it.each([
    ['05:59', 'night'], ['06:00', 'dawn'], ['12:00', 'day'], ['18:30', 'dusk'], ['23:00', 'night'],
  ])('à %s, heure de Touba : %s', (time, mood) => {
    expect(moodAt(new Date(`2027-07-20T${time}:00Z`))).toBe(mood)
  })
})

it('guessQuality ménage les appareils modestes', () => {
  expect(guessQuality({ memory: 2, cores: 8 })).toBe('low')
  expect(guessQuality({ cores: 4 })).toBe('low')
  expect(guessQuality({ memory: 8, cores: 8, saveData: true })).toBe('low')
  expect(guessQuality({ memory: 8, cores: 8 })).toBe('high')
  expect(guessQuality({})).toBe('high')
})
