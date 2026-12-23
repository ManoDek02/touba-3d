import type { Category } from '../domain/place'
import type { Mood } from '../domain/mood'
import type { PointKind } from '../domain/personalPoint'

/** Tracés 24 × 24, sans remplissage. Partagés entre React et les marqueurs de la carte. */
export const ICONS = {
  mosque: 'M4 21V11M20 21V11M4 8v0M20 8v0M7 21v-7c0-3 5-4 5-8 0 4 5 5 5 8v7M10 21v-3a2 2 0 0 1 4 0v3M2 21h20',
  history: 'M4 12a8 8 0 1 0 2.500-5.800M4 4v4.500h4.500M12 7.500V12l3 2',
  market: 'M4 10l1.500-6h13L20 10M4 10a2.700 2.700 0 0 0 5.300 0 2.700 2.700 0 0 0 5.400 0A2.700 2.700 0 0 0 20 10M5.500 13v8h13v-8M10 21v-5h4v5',
  book: 'M12 6c-2-1.6-5-2-9-2v14c4 0 7 .4 9 2 2-1.6 5-2 9-2V4c-4 0-7 .4-9 2zM12 6v14',
  health: 'M12 5v14M5 12h14',
  shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
  bus: 'M5 17V6a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v11zM5 11h14M8 17v2M16 17v2M8.5 14h0M15.5 14h0',
  dawn: 'M3 19h18M7 15a5 5 0 0 1 10 0M12 3v5M9.5 5.500L12 3l2.5 2.500M4 11l1.5 1M20 11l-1.5 1',
  day: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.400M17.6 17.600L19 19M5 19l1.4-1.400M17.6 6.400L19 5',
  dusk: 'M3 19h18M7 15a5 5 0 0 1 10 0M12 8V3M9.5 5.500L12 8l2.5-2.500M4 11l1.5 1M20 11l-1.5 1',
  night: 'M20 14.500A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.500z',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l5 5',
  locate: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v4M12 18v4M2 12h4M18 12h4',
  walk: 'M13 4h0M9 21l2.5-6L9 12.5 10 8l3-.500 2 3.5 3 1M14.5 21L13 16l-1.5-1.500M10 8l-3 2v3',
  phone: 'M8 2h8a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1zM11 18.5h2M3 9l-1.500 3L3 15M21 9l1.5 3-1.500 3',
  sound: 'M4 9.5v5h3.500l5 4.500V5l-5 4.500zM16 9a4.200 4.200 0 0 1 0 6M18.500 6.500a8 8 0 0 1 0 11',
  play: 'M7 4l13 8-13 8z',
  pause: 'M8 5v14M16 5v14',
  previous: 'M15 5l-7 7 7 7',
  next: 'M9 5l7 7-7 7',
  close: 'M6 6l12 12M18 6L6 18',
  home: 'M3 11l9-8 9 8M5 9.500V21h5v-6h4v6h5V9.5',
  flag: 'M6 22V3M6 4h12l-3 4.5 3 4.500H6',
  share: 'M12 15V3M7.5 7.500L12 3l4.5 4.500M5 12v9h14v-9',
  pin: 'M12 22s7-6.5 7-12a7 7 0 0 0-14 0c0 5.5 7 12 7 12zM12 10h0',
  check: 'M5 12.5l5 5L20 7',
  download: 'M12 3v12M7 10.5l5 5 5-5M4 20h16',
  down: 'M5 9l7 7 7-7',
  up: 'M5 15l7-7 7 7',
} as const

export type IconName = keyof typeof ICONS

export const CATEGORY_ICONS: Record<Category, IconName> = {
  spirituel: 'mosque',
  histoire: 'history',
  savoir: 'book',
  commerce: 'market',
  sante: 'health',
  securite: 'shield',
  transport: 'bus',
}
export const POINT_ICONS: Record<PointKind, IconName> = { retour: 'home', rdv: 'flag' }
export const MOOD_ICONS: Record<Mood, IconName> = { dawn: 'dawn', day: 'day', dusk: 'dusk', night: 'night' }

export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path d={ICONS[name]} />
    </svg>
  )
}

/** Version DOM, pour les marqueurs créés hors de React. */
export function createIconElement(name: IconName, size: number): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(ns, 'svg')
  svg.setAttribute('class', 'icon')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('width', String(size))
  svg.setAttribute('height', String(size))
  svg.setAttribute('aria-hidden', 'true')
  const path = document.createElementNS(ns, 'path')
  path.setAttribute('d', ICONS[name])
  svg.append(path)
  return svg
}
