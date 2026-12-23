import { afterEach, expect, it } from 'vitest'
import { useAppStore } from '../state/store'
import { PLACES } from './places'
import { TOURS, type TourId } from './tour'

const IDS = Object.keys(TOURS) as TourId[]
afterEach(() => useAppStore.setState(useAppStore.getInitialState()))

it.each(IDS)('visite « %s » : chaque étape existe, une seule fois', (id) => {
  const steps: readonly string[] = TOURS[id].steps
  const known = PLACES.map((place) => place.id)
  expect(steps.filter((step) => !known.includes(step))).toEqual([])
  expect(new Set(steps).size).toBe(steps.length)
})

it.each(IDS)('visite « %s » : se déroule jusqu’au bout, puis se termine', (id) => {
  useAppStore.getState().startTour(id)
  const seen: (string | null)[] = []
  for (let step = useAppStore.getState().tourStep; step !== null; step = useAppStore.getState().tourStep) {
    seen.push(useAppStore.getState().selectedId)
    useAppStore.getState().goToTourStep(step + 1)
  }
  expect(seen).toEqual(TOURS[id].steps)
  expect(useAppStore.getState().selectedId).toBeNull()
})
