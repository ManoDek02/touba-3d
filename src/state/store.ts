import { create } from 'zustand'
import type { LngLat } from '../domain/geo'
import type { Category } from '../domain/place'
import type { Route } from '../routing/RoadGraph'

export type Theme = 'day' | 'night'

export interface UserPosition {
  lngLat: LngLat
  /** Marge d'erreur annoncée par l'appareil, en mètres. */
  accuracy: number
}

export type GeoStatus = 'off' | 'locating' | 'active' | 'denied' | 'unavailable'

/** Départ du trajet : la position du visiteur ou l'identifiant d'un lieu. */
export type Origin = 'me' | (string & {})

export type RouteState =
  | { status: 'idle' | 'loading' | 'error' | 'unreachable' }
  | { status: 'ready'; route: Route }

interface AppState {
  selectedId: string | null
  category: Category | null
  query: string
  theme: Theme
  geoStatus: GeoStatus
  position: UserPosition | null
  destinationId: string | null
  origin: Origin
  routeState: RouteState
  select: (id: string | null) => void
  setCategory: (category: Category | null) => void
  setQuery: (query: string) => void
  toggleTheme: () => void
  setGeo: (geoStatus: GeoStatus, position?: UserPosition | null) => void
  goTo: (destinationId: string | null) => void
  setOrigin: (origin: Origin) => void
  setRouteState: (routeState: RouteState) => void
}

export const useAppStore = create<AppState>()((set) => ({
  selectedId: null,
  category: null,
  query: '',
  theme: 'day',
  geoStatus: 'off',
  position: null,
  destinationId: null,
  origin: 'me',
  routeState: { status: 'idle' },
  select: (selectedId) => set({ selectedId, destinationId: null }),
  setCategory: (category) => set({ category }),
  setQuery: (query) => set({ query }),
  toggleTheme: () => set((s) => ({ theme: s.theme === 'day' ? 'night' : 'day' })),
  setGeo: (geoStatus, position) =>
    set((s) => ({ geoStatus, position: position === undefined ? s.position : position })),
  goTo: (destinationId) => set({ destinationId }),
  setOrigin: (origin) => set({ origin }),
  setRouteState: (routeState) => set({ routeState }),
}))
