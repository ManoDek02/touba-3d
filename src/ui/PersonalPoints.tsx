import { isInArea } from '../data/area'
import { distanceMeters, formatDistance } from '../domain/geo'
import type { PointKind } from '../domain/personalPoint'
import { useAppStore } from '../state/store'
import { Icon, POINT_ICONS } from './icons'

const EMPTY: Record<PointKind, { title: string; hint: string }> = {
  retour: { title: 'Mon point de retour', hint: 'Retrouver mon logement ou mon car' },
  rdv: { title: 'Un rendez-vous', hint: 'Se retrouver avec ses proches' },
}

/** Raccourcis vers les deux repères du visiteur, en tête de liste. */
export function PersonalPoints() {
  const { points, position, select, startDraft } = useAppStore()
  const me = position && isInArea(position.lngLat) ? position.lngLat : null
  return (
    <ul className="points" aria-label="Mes repères">
      {(['retour', 'rdv'] as const).map((kind) => {
        const point = points[kind]
        const hint = point && me ? `${formatDistance(distanceMeters(me, point.position))} de vous` : 'Voir et y aller'
        return (
          <li key={kind}>
            <button type="button" className="point" data-kind={kind} data-set={point !== null} onClick={() => (point ? select(kind) : startDraft(kind))}>
              <Icon name={POINT_ICONS[kind]} />
              <strong>{point?.name ?? EMPTY[kind].title}</strong>
              <small>{point ? hint : EMPTY[kind].hint}</small>
            </button>
          </li>
        )
      })}
    </ul>
  )
}
