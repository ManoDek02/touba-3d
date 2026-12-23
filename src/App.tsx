import { useState } from 'react'
import { PLACES } from './data/places'
import { startLocating } from './geolocation/geolocation'
import { MapView } from './map/MapView'
import { prepareOffline } from './offline/register'
import { useRouting } from './routing/useRouting'
import { isPointKind, NAME_MAX } from './domain/personalPoint'
import { useAppStore } from './state/store'
import { findTarget } from './state/targets'
import { useMeetingLink } from './state/useMeetingLink'
import { Icon } from './ui/icons'
import { IncomingMeeting } from './ui/IncomingMeeting'
import { MoodPicker } from './ui/MoodPicker'
import { PlaceCard } from './ui/PlaceCard'
import { PlaceList } from './ui/PlaceList'
import { PointCard } from './ui/PointCard'
import { PointEditor } from './ui/PointEditor'
import { QualityPicker } from './ui/QualityPicker'
import { RoutePanel } from './ui/RoutePanel'
import { TourBar } from './ui/TourBar'
import { WalkBar } from './ui/WalkBar'

export default function App() {
  const {
    selectedId, select, mood, destinationId, origin, goTo, setOrigin, panelOpen, setPanelOpen, tourStep,
    points, draft, incoming, startDraft, walking,
  } = useAppStore()
  const [ready, setReady] = useState(false)
  useMeetingLink()
  useRouting()
  const destination = findTarget(destinationId, points)
  const point = isPointKind(selectedId) ? points[selectedId] : null
  const selected = PLACES.find((place) => place.id === selectedId)

  const go = (id: string) => {
    if (origin === id) setOrigin('me')
    if (origin === 'me' || origin === id) startLocating()
    goTo(id)
  }

  return (
    <div className="app" data-walking={walking} data-theme={mood === 'night' ? 'night' : 'day'}>
      <MapView onReady={() => {
        setReady(true)
        prepareOffline()
      }} />
      <aside className="panel" data-open={panelOpen} hidden={tourStep !== null || walking}>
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
        <div className="panel-body" hidden={!panelOpen} key={`${incoming !== null}-${draft?.kind}-${selectedId}-${destinationId}`}>
          {incoming ? (
            <IncomingMeeting meeting={incoming} />
          ) : draft ? (
            <PointEditor draft={draft} />
          ) : destination ? (
            <RoutePanel destination={destination} />
          ) : point && isPointKind(selectedId) ? (
            <PointCard kind={selectedId} point={point} onGo={() => go(selectedId)} />
          ) : !selected ? (
            <>
              <PlaceList />
              <QualityPicker />
            </>
          ) : (
            <PlaceCard place={selected} onClose={() => select(null)} onGo={() => go(selected.id)} onMeet={() =>
              startDraft('rdv', { position: selected.position, name: selected.name.slice(0, NAME_MAX), when: '' })
            } />
          )}
        </div>
      </aside>
      {tourStep !== null && <TourBar step={tourStep} />}
      {walking && <WalkBar />}
      <div className="veil" data-ready={ready} aria-hidden={ready}>
        <p>Touba</p>
        <span>{ready ? '' : 'Préparation de la carte…'}</span>
      </div>
    </div>
  )
}
