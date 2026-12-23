import { afterEach, expect, it, vi } from 'vitest'
import { measureFrames } from './camera'

afterEach(() => vi.restoreAllMocks())

it('juge la fluidité sur les images en mouvement, sans compter les pauses', () => {
  let now = 0
  vi.spyOn(performance, 'now').mockImplementation(() => now)
  let render = () => {}
  const map = { on: vi.fn((_: string, listener: () => void) => void (render = listener)), off: vi.fn() }
  const report = vi.fn()
  measureFrames(map as never, report)
  for (let i = 0; i < 90 && report.mock.calls.length === 0; i++) {
    now += i % 3 === 0 ? 5000 : 20
    render()
  }
  expect(report).toHaveBeenCalledExactlyOnceWith(20)
  expect(map.off).toHaveBeenCalledOnce()
})
