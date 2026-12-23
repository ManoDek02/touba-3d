import { useEffect, useRef } from 'react'
import { isInArea } from '../data/area'
import { PLACES } from '../data/places'
import { distanceMeters, type LngLat } from '../domain/geo'
import { useAppStore, type Origin } from '../state/store'
import { RoadGraph } from './RoadGraph'

/** En dessous de ce déplacement, on garde le trajet déjà calculé. */
const RECOMPUTE_AFTER_M = 8

let graph: Promise<RoadGraph> | null = null

function loadGraph(): Promise<RoadGraph> {
  graph ??= fetch(`${import.meta.env.BASE_URL}data/roads.json`)
    .then((response) => {
      if (!response.ok) throw new Error(`roads.json : ${response.status}`)
      return response.json()
    })
    .then((data) => new RoadGraph(data))
    .catch((error: unknown) => {
      graph = null // Permet de réessayer.
      throw error
    })
  return graph
}

const positionOf = (id: string | null) => PLACES.find((place) => place.id === id)?.position

/** Tient le trajet à jour selon le départ, la destination et les déplacements. */
export function useRouting() {
  const { origin, destinationId, position, setRouteState } = useAppStore()
  const last = useRef<{ from: LngLat; to: LngLat; origin: Origin } | null>(null)
  const me = position && isInArea(position.lngLat) ? position.lngLat : undefined
  const from = origin === 'me' ? me : positionOf(origin)
  const to = positionOf(destinationId)

  useEffect(() => {
    if (!from || !to) {
      last.current = null
      setRouteState({ status: 'idle' })
      return
    }
    const previous = last.current
    const sameTrip = previous?.to === to && previous.origin === origin
    if (sameTrip && distanceMeters(previous.from, from) < RECOMPUTE_AFTER_M) return
    // Pendant un simple déplacement, l'ancien tracé reste affiché.
    if (!sameTrip) setRouteState({ status: 'loading' })
    last.current = { from, to, origin }

    const isCurrent = () => last.current?.from === from && last.current.to === to
    loadGraph().then(
      (roads) => {
        if (!isCurrent()) return
        const route = roads.findRoute(from, to)
        setRouteState(route ? { status: 'ready', route } : { status: 'unreachable' })
      },
      () => {
        if (!isCurrent()) return
        last.current = null
        setRouteState({ status: 'error' })
      },
    )
  }, [from, to, origin, setRouteState])
}
