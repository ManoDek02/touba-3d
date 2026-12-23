import { isInArea } from '../data/area'
import { MOSQUE_ORIGIN } from '../data/mosque'
import { PLACES } from '../data/places'
import { TOURS, type TourId } from '../data/tour'
import { distanceMeters, formatDistance } from '../domain/geo'
import { CATEGORIES, filterPlaces, type Category } from '../domain/place'
import { useAppStore } from '../state/store'
import { CodeEntry } from './CodeEntry'
import { CATEGORY_ICONS, Icon } from './icons'
import { LocateButton, LocationNotice } from './LocateButton'
import { OfflineStatus } from './OfflineStatus'
import { PersonalPoints } from './PersonalPoints'

const TOUR_IDS = Object.keys(TOURS) as TourId[]
const CATEGORY_KEYS = Object.keys(CATEGORIES) as Category[]

export function PlaceList() {
  const { query, category, setQuery, setCategory, select, position, startTour, startWalk } = useAppStore()
  const me = position && isInArea(position.lngLat) ? position.lngLat : null
  const reference = me ?? MOSQUE_ORIGIN
  const places = filterPlaces(PLACES, query, category).map((place) => ({
    ...place,
    meters: distanceMeters(reference, place.position),
  }))
  if (me) places.sort((a, b) => a.meters - b.meters)

  return (
    <>
      <PersonalPoints />
      <CodeEntry />
      <OfflineStatus />
      <button type="button" className="tour-start is-walk" onClick={startWalk}>
        <Icon name="walk" size={22} />
        <span>
          <strong>Marcher sur le parvis</strong>
          <small>À hauteur d’homme, au pied de la Grande Mosquée.</small>
        </span>
      </button>
      {TOUR_IDS.map((id) => (
        <button key={id} type="button" className="tour-start" onClick={() => startTour(id)}>
          <Icon name="play" size={18} />
          <span>
            <strong>{TOURS[id].title}</strong>
            <small>Visite guidée en {TOURS[id].steps.length} étapes. {TOURS[id].detail}.</small>
          </span>
        </button>
      ))}
      <div className="search">
        <Icon name="search" size={18} />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Chercher un lieu…"
          aria-label="Chercher un lieu"
        />
      </div>
      <div className="chips" role="group" aria-label="Filtrer par catégorie">
        {CATEGORY_KEYS.map((key) => (
          <button
            key={key}
            type="button"
            className="chip"
            aria-pressed={category === key}
            onClick={() => setCategory(category === key ? null : key)}
          >
            {CATEGORIES[key].label}
          </button>
        ))}
      </div>
      <LocateButton />
      <LocationNotice />
      <ul className="places">
        {places.map((place) => (
          <li key={place.id}>
            <button type="button" className="place" onClick={() => select(place.id)}>
              <span
                className="place-icon"
                style={{ background: CATEGORIES[place.category].color }}
                aria-hidden="true"
              >
                <Icon name={CATEGORY_ICONS[place.category]} />
              </span>
              <span>
                <strong>{place.name}</strong>
                <small>
                  {!me && place.id === 'grande-mosquee'
                    ? 'Centre de la ville sainte'
                    : `${formatDistance(place.meters)} de ${me ? 'vous' : 'la mosquée'}, à vol d’oiseau`}
                </small>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {places.length === 0 && <p className="empty">Aucun lieu ne correspond à cette recherche.</p>}
    </>
  )
}
