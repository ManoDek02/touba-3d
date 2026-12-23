import { create } from 'zustand'
import { TOUR } from '../data/tour'
import type { LngLat } from '../domain/geo'
import { moodAt, type Mood } from '../domain/mood'
import type { Category } from '../domain/place'
import type { Quality } from '../domain/quality'
import type { Route } from '../routing/RoadGraph'
import { initialQuality } from './quality'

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
  mood: Mood
  quality: Quality
  panelOpen: boolean
  /** Étape de la visite guidée, ou null hors visite. */
  tourStep: number | null
  tourPaused: boolean
  geoStatus: GeoStatus
  position: UserPosition | null
  destinationId: string | null
  origin: Origin
  routeState: RouteState
  select: (id: string | null) => void
  setCategory: (category: Category | null) => void
  setQuery: (query: string) => void
  setMood: (mood: Mood) => void
  setQuality: (quality: Quality) => void
  setPanelOpen: (panelOpen: boolean) => void
  /** Va à une étape ; au-delà de la dernière, la visite se termine. */
  goToTourStep: (step: number | null) => void
  setTourPaused: (tourPaused: boolean) => void
  setGeo: (geoStatus: GeoStatus, position?: UserPosition | null) => void
  goTo: (destinationId: string | null) => void
  setOrigin: (origin: Origin) => void
  setRouteState: (routeState: RouteState) => void
}

export const useAppStore = create<AppState>()((set) => ({
  selectedId: null,
  category: null,
  query: '',
  mood: moodAt(new Date()),
  quality: initialQuality(),
  panelOpen: true,
  tourStep: null,
  tourPaused: false,
  geoStatus: 'off',
  position: null,
  destinationId: null,
  origin: 'me',
  routeState: { status: 'idle' },
  // Choisir un lieu à la main met fin à la visite guidée et montre sa fiche.
  select: (selectedId) => set({ selectedId, destinationId: null, tourStep: null, panelOpen: true }),
  setCategory: (category) => set({ category }),
  setQuery: (query) => set({ query }),
  setMood: (mood) => set({ mood }),
  setQuality: (quality) => set({ quality }),
  setPanelOpen: (panelOpen) => set({ panelOpen }),
  goToTourStep: (step) => {
    if (step === null || step < 0 || step >= TOUR.length) set({ tourStep: null, selectedId: null, tourPaused: false })
    else set({ tourStep: step, selectedId: TOUR[step], destinationId: null })
  },
  setTourPaused: (tourPaused) => set({ tourPaused }),
  setGeo: (geoStatus, position) =>
    set((s) => ({ geoStatus, position: position === undefined ? s.position : position })),
  goTo: (destinationId) => set({ destinationId }),
  setOrigin: (origin) => set({ origin }),
  setRouteState: (routeState) => set({ routeState }),
}))
