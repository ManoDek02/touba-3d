import { isInArea } from '../data/area'
import { formatDistance, formatWalk } from '../domain/geo'
import { startLocating } from '../geolocation/geolocation'
import { useAppStore } from '../state/store'
import { allTargets, type Target } from '../state/targets'
import { LocateButton, LocationNotice } from './LocateButton'

const ARRIVAL_M = 30

export function RoutePanel({ destination }: { destination: Target }) {
  const { origin, setOrigin, goTo, position, routeState, points } = useAppStore()
  const fromMe = origin === 'me'
  const located = position !== null && isInArea(position.lngLat)
  // « Partir du lieu où l'on va » n'a pas de sens : on l'écarte de la liste.
  const starts = allTargets(points).filter((place) => place.id !== destination.id)

  return (
    <section className="route">
      <button type="button" className="back" onClick={() => goTo(null)}>
        ← Fermer l’itinéraire
      </button>
      <h2>Vers {destination.name}</h2>
      <label>
        Départ
        <select
          value={origin}
          onChange={(event) => {
            setOrigin(event.target.value)
            if (event.target.value === 'me') startLocating()
          }}
        >
          <option value="me">Ma position</option>
          {starts.map((place) => (
            <option key={place.id} value={place.id}>
              {place.name}
            </option>
          ))}
        </select>
      </label>

      {fromMe && <LocationNotice />}
      {fromMe && !located && <LocateButton />}

      <div aria-live="polite">
        {routeState.status === 'loading' && <p>Calcul du trajet…</p>}
        {routeState.status === 'error' && (
          <p className="notice">Le plan des rues n’a pas pu être chargé. Vérifiez votre connexion, puis rouvrez l’itinéraire.</p>
        )}
        {routeState.status === 'unreachable' && (
          <p className="notice">Aucune rue connue n’est assez proche du départ. Choisissez un autre lieu.</p>
        )}
        {routeState.status === 'ready' &&
          (fromMe && routeState.route.meters < ARRIVAL_M ? (
            <p className="walk"><strong>Vous êtes arrivé</strong></p>
          ) : (
            <p className="walk">
              <strong>{formatWalk(routeState.route.meters)}</strong> à pied
              <span>{formatDistance(routeState.route.meters)}</span>
            </p>
          ))}
      </div>
      {routeState.status === 'ready' && (
        <p className="hint">
          Durée estimée hors affluence. Pendant le Magal, des rues peuvent être fermées : suivez les
          consignes sur place.
        </p>
      )}
    </section>
  )
}
