import { useState } from 'react'
import { PLACES } from './data/places'
import { startLocating } from './geolocation/geolocation'
import { MapView } from './map/MapView'
import { useRouting } from './routing/useRouting'
import { useAppStore } from './state/store'
import { Icon } from './ui/icons'
import { MoodPicker } from './ui/MoodPicker'
import { PlaceCard } from './ui/PlaceCard'
import { PlaceList } from './ui/PlaceList'
import { QualityPicker } from './ui/QualityPicker'
import { RoutePanel } from './ui/RoutePanel'
import { TourBar } from './ui/TourBar'

export default function App() {
  const { selectedId, select, mood, destinationId, origin, goTo, setOrigin, panelOpen, setPanelOpen, tourStep } = useAppStore()
  const [ready, setReady] = useState(false)
  useRouting()
  const selected = PLACES.find((place) => place.id === selectedId)

  const go = (id: string) => {
    if (origin === id) setOrigin('me')
    if (origin === 'me' || origin === id) startLocating()
    goTo(id)
  }

  return (
    <div className="app" data-theme={mood === 'night' ? 'night' : 'day'}>
      <MapView onReady={() => setReady(true)} />
      <aside className="panel" data-open={panelOpen} hidden={tourStep !== null}>
        <header>
          <h1>Touba <span>3D</span></h1>
          <MoodPicker />
          <button
            type="button"
            className="fold"
            aria-expanded={panelOpen}
            aria-label={panelOpen ? 'Réduire le panneau' : 'Ouvrir le panneau'}
            onClick={() => setPanelOpen(!panelOpen)}
          >
            <Icon name={panelOpen ? 'down' : 'up'} />
          </button>
        </header>
        <div className="panel-body" hidden={!panelOpen} key={`${selectedId}-${destinationId}`}>
          {!selected ? (
            <>
              <PlaceList />
              <QualityPicker />
            </>
          ) : destinationId ? (
            <RoutePanel destination={selected} />
          ) : (
            <PlaceCard place={selected} onClose={() => select(null)} onGo={() => go(selected.id)} />
          )}
        </div>
      </aside>
      {tourStep !== null && <TourBar step={tourStep} />}
      <div className="veil" data-ready={ready} aria-hidden={ready}>
        <p>Touba</p>
        <span>{ready ? '' : 'Préparation de la carte…'}</span>
      </div>
    </div>
  )
}
