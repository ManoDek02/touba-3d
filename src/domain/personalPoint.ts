import { isInArea } from '../data/area'
import type { LngLat } from './geo'
import { decodePosition, encodePosition } from './meetingCode'

/** `retour` : là où l'on dort, ou son car. `rdv` : là où l'on se retrouve. */
export type PointKind = 'retour' | 'rdv'

export interface PersonalPoint {
  position: LngLat
  name: string
  /** Date et heure de Touba, au format « 2027-07-25T16:30 ». */
  when?: string
}

export type PersonalPoints = Record<PointKind, PersonalPoint | null>

export const NO_POINTS: PersonalPoints = { retour: null, rdv: null }
export const DEFAULT_NAMES: Record<PointKind, string> = { retour: 'Mon point de retour', rdv: 'Notre rendez-vous' }
export const NAME_MAX = 40

export const isPointKind = (id: string | null): id is PointKind => id === 'retour' || id === 'rdv'

const WHEN = /^\d{4}-\d\d-\d\dT\d\d:\d\d$/
// Le Sénégal vit à l'heure UTC : on lit et on affiche donc sans conversion.
const toDate = (when: string) => new Date(`${when}:00Z`)

export function cleanWhen(when: unknown): string | undefined {
  return typeof when === 'string' && WHEN.test(when) && !Number.isNaN(toDate(when).getTime()) ? when : undefined
}

export const cleanName = (name: unknown, kind: PointKind) =>
  (typeof name === 'string' ? name.replace(/\s+/g, ' ').trim().slice(0, NAME_MAX) : '') || DEFAULT_NAMES[kind]

export const formatWhen = (when: string) =>
  toDate(when).toLocaleString('fr-FR', {
    weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'UTC',
  })

const LATE_AFTER_MS = 60 * 60 * 1000
export const isPast = (when: string, now: Date) => now.getTime() - toDate(when).getTime() > LATE_AFTER_MS

/**
 * Lien de rendez-vous. Tout est après le « # », que les navigateurs n'envoient
 * jamais au serveur : l'hébergeur ne voit ni le lieu ni l'heure.
 */
export function meetingLink(point: PersonalPoint, baseUrl: string): string {
  const params = new URLSearchParams({ rdv: encodePosition(point.position), nom: point.name })
  if (point.when) params.set('quand', point.when)
  return `${baseUrl.split('#')[0]}#${params}`
}

/** Lit un lien reçu. Son contenu vient d'ailleurs : rien n'est repris sans contrôle. */
export function parseMeetingHash(hash: string): PersonalPoint | 'invalid' | null {
  const params = new URLSearchParams(hash.replace(/^#/, ''))
  const code = params.get('rdv')
  if (code === null) return null
  const position = decodePosition(code)
  if (!position) return 'invalid'
  return { position, name: cleanName(params.get('nom'), 'rdv'), when: cleanWhen(params.get('quand')) }
}

function parsePoint(value: unknown, kind: PointKind): PersonalPoint | null {
  if (typeof value !== 'object' || value === null || !('position' in value)) return null
  const { position, name, when } = value as Record<string, unknown>
  if (!Array.isArray(position) || position.length !== 2 || !position.every(Number.isFinite)) return null
  const [lng, lat] = position as [number, number]
  return isInArea([lng, lat]) ? { position: [lng, lat], name: cleanName(name, kind), when: cleanWhen(when) } : null
}

/** Relit la sauvegarde de l'appareil ; un repère abîmé est ignoré, pas l'autre. */
export function parsePoints(json: string | null): PersonalPoints {
  try {
    const value: unknown = JSON.parse(json ?? 'null')
    if (typeof value !== 'object' || value === null) return NO_POINTS
    const { retour, rdv } = value as Record<string, unknown>
    return { retour: parsePoint(retour, 'retour'), rdv: parsePoint(rdv, 'rdv') }
  } catch {
    return NO_POINTS
  }
}
