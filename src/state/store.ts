import { create } from 'zustand'
import { TOURS, type TourId } from '../data/tour'
import type { LngLat } from '../domain/geo'
import { moodAt, type Mood } from '../domain/mood'
import { cleanName, cleanWhen, type PersonalPoint, type PersonalPoints, type PointKind } from '../domain/personalPoint'
import type { Category } from '../domain/place'
import type { Quality } from '../domain/quality'
import type { OfflineStatus } from '../offline/register'
import type { Route } from '../routing/RoadGraph'
import { loadPoints, onPointsChanged, savePoints } from './personalPoints'
import { initialQuality } from './quality'

export interface UserPosition {
  lngLat: LngLat
  /** Marge d'erreur annoncée par l'appareil, en mètres. */
  accuracy: number
}

export type GeoStatus = 'off' | 'locating' | 'active' | 'denied' | 'unavailable'

/** Départ du trajet : la position du visiteur, ou l'identifiant d'un lieu ou d'un repère. */
export type Origin = 'me' | (string & {})

export type RouteState =
  | { status: 'idle' | 'loading' | 'error' | 'unreachable' }
  | { status: 'ready'; route: Route }

/** Repère en cours de placement. */
export interface Draft {
  kind: PointKind
  position: LngLat | null
  name: string
  when: string
}

interface AppState {
  offline: OfflineStatus
  /** Une nouvelle version est téléchargée et attend l'accord du visiteur. */
  updateReady: boolean
  /** Le navigateur propose d'ajouter l'application à l'écran d'accueil. */
  canInstall: boolean
  points: PersonalPoints
  /** Vrai si l'appareil a refusé la dernière sauvegarde. */
  storageFailed: boolean
  draft: Draft | null
  /** Rendez-vous reçu, en attente d'accord. */
  incoming: PersonalPoint | 'invalid' | null
  startDraft: (kind: PointKind, preset?: Partial<Draft>) => void
  updateDraft: (change: Partial<Omit<Draft, 'kind'>>) => void
  saveDraft: () => void
  cancelDraft: () => void
  removePoint: (kind: PointKind) => void
  setIncoming: (incoming: PersonalPoint | 'invalid' | null) => void
  acceptIncoming: () => void
  selectedId: string | null
  category: Category | null
  query: string
  mood: Mood
  quality: Quality
  panelOpen: boolean
  tour: TourId
  /** Étape de la visite guidée, ou null hors visite. */
  tourStep: number | null
  tourPaused: boolean
  /** Promenade à hauteur d'homme sur le parvis. */
  walking: boolean
  startWalk: () => void
  stopWalk: () => void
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
  startTour: (tour: TourId) => void
  /** Va à une étape ; au-delà de la dernière, la visite se termine. */
  goToTourStep: (step: number | null) => void
  setTourPaused: (tourPaused: boolean) => void
  setGeo: (geoStatus: GeoStatus, position?: UserPosition | null) => void
  goTo: (destinationId: string | null) => void
  setOrigin: (origin: Origin) => void
  setRouteState: (routeState: RouteState) => void
}

const store = (points: PersonalPoints) => ({ points, storageFailed: !savePoints(points) })

export const useAppStore = create<AppState>()((set) => ({
  offline: { state: 'unsupported' },
  updateReady: false,
  canInstall: false,
  points: loadPoints(),
  storageFailed: false,
  draft: null,
  incoming: null,
  startDraft: (kind, preset) =>
    set(({ points }) => {
      const { position = null, name = '', when = '' } = points[kind] ?? {}
      return { draft: { kind, position, name, when, ...preset }, destinationId: null, tourStep: null, panelOpen: true }
    }),
  updateDraft: (change) => set(({ draft }) => ({ draft: draft && { ...draft, ...change } })),
  saveDraft: () =>
    set(({ draft, points }) => {
      if (!draft?.position) return {}
      const { kind, position } = draft
      const point = { position, name: cleanName(draft.name, kind), when: cleanWhen(draft.when) }
      return { ...store({ ...points, [kind]: point }), draft: null, selectedId: kind }
    }),
  cancelDraft: () => set({ draft: null }),
  removePoint: (kind) =>
    set(({ points, origin }) => ({
      ...store({ ...points, [kind]: null }),
      selectedId: null,
      destinationId: null,
      origin: origin === kind ? 'me' : origin,
    })),
  setIncoming: (incoming) => set({ incoming, ...(incoming && { draft: null, destinationId: null, tourStep: null, walking: false, panelOpen: true }) }),
  acceptIncoming: () =>
    set(({ incoming, points }) =>
      incoming && incoming !== 'invalid'
        ? { ...store({ ...points, rdv: incoming }), incoming: null, selectedId: 'rdv' }
        : { incoming: null },
    ),
  selectedId: null,
  category: null,
  query: '',
  mood: moodAt(new Date()),
  quality: initialQuality(),
  panelOpen: true,
  tour: 'mosquee',
  tourStep: null,
  tourPaused: false,
  walking: false,
  startWalk: () => set({ walking: true, tourStep: null, selectedId: null, destinationId: null, draft: null }),
  stopWalk: () => set({ walking: false }),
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
  startTour: (tour) => set({ tour, tourStep: 0, tourPaused: false, selectedId: TOURS[tour].steps[0], destinationId: null }),
  goToTourStep: (step) =>
    set(({ tour }) => {
      const selectedId = step === null ? undefined : TOURS[tour].steps[step]
      return selectedId
        ? { tourStep: step, selectedId, destinationId: null }
        : { tourStep: null, selectedId: null, tourPaused: false }
    }),
  setTourPaused: (tourPaused) => set({ tourPaused }),
  setGeo: (geoStatus, position) =>
    set((s) => ({ geoStatus, position: position === undefined ? s.position : position })),
  goTo: (destinationId) => set({ destinationId }),
  setOrigin: (origin) => set({ origin }),
  setRouteState: (routeState) => set({ routeState }),
}))

// Sans cela, un vieil onglet effacerait en enregistrant ce qu'un autre vient d'ajouter.
onPointsChanged((points) => useAppStore.setState({ points }))
