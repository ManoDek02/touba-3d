import { PLACES } from './data/places'
import { MapView } from './map/MapView'
import { startLocating } from './geolocation/geolocation'
import { useRouting } from './routing/useRouting'
import { useAppStore } from './state/store'
import { PlaceCard } from './ui/PlaceCard'
import { PlaceList } from './ui/PlaceList'
import { RoutePanel } from './ui/RoutePanel'

export default function App() {
  const { selectedId, select, theme, toggleTheme, destinationId, origin, goTo, setOrigin } = useAppStore()
  useRouting()
  const selected = PLACES.find((place) => place.id === selectedId)

  const go = (id: string) => {
    if (origin === id) setOrigin('me')
    if (origin === 'me' || origin === id) startLocating()
    goTo(id)
  }

  return (
    <div className="app" data-theme={theme}>
      <MapView />
      <aside className="panel">
        <header>
          <h1>Touba 3D</h1>
          <button type="button" className="theme" onClick={toggleTheme}>
            {theme === 'day' ? 'Voir de nuit' : 'Voir de jour'}
          </button>
        </header>
        <div className="panel-body" key={`${selectedId}-${destinationId}`}>
          {!selected ? (
            <PlaceList />
          ) : destinationId ? (
            <RoutePanel destination={selected} />
          ) : (
            <PlaceCard place={selected} onClose={() => select(null)} onGo={() => go(selected.id)} />
          )}
        </div>
      </aside>
    </div>
  )
}
