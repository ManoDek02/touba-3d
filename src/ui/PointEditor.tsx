import { useEffect, useState } from 'react'
import { isInArea } from '../data/area'
import { PLACES } from '../data/places'
import { NAME_MAX } from '../domain/personalPoint'
import { startLocating } from '../geolocation/geolocation'
import { useAppStore, type Draft } from '../state/store'
import { Icon } from './icons'
import { LocationNotice } from './LocateButton'

const SUGGESTIONS = ['Mon logement', 'Mon car', 'Ma tente']

/** Place ou déplace un repère. La carte réagit au toucher tant que ce panneau est ouvert. */
export function PointEditor({ draft }: { draft: Draft }) {
  const { updateDraft, saveDraft, cancelDraft, position, geoStatus } = useAppStore()
  const [waiting, setWaiting] = useState(false)
  const me = position && isInArea(position.lngLat) ? position : null
  const isReturn = draft.kind === 'retour'
  const failed = geoStatus === 'denied' || geoStatus === 'unavailable' || (position !== null && !me)

  useEffect(() => {
    if (!waiting) return
    if (me) updateDraft({ position: me.lngLat })
    if (me || failed) setWaiting(false)
  }, [waiting, me, failed, updateDraft])

  return (
    <form
      className="editor"
      onSubmit={(event) => {
        event.preventDefault()
        saveDraft()
      }}
    >
      <button type="button" className="back" onClick={cancelDraft}>← Annuler</button>
      <h2>{isReturn ? 'Mon point de retour' : 'Point de rendez-vous'}</h2>
      <p className="step" role="status">
        {draft.position ? 'Repère placé. Touchez la carte pour l’ajuster.' : 'Touchez la carte à l’endroit voulu, ou :'}
      </p>
      <button
        type="button"
        className="secondary"
        disabled={waiting}
        onClick={() => {
          startLocating()
          setWaiting(true)
        }}
      >
        <Icon name="locate" />
        {waiting ? 'Recherche de votre position…' : 'Utiliser ma position'}
      </button>
      <LocationNotice />
      {!isReturn && (
        <label className="field">
          Ou un lieu connu
          <select
            value={PLACES.find((place) => place.position === draft.position)?.id ?? ''}
            onChange={(event) => {
              const place = PLACES.find(({ id }) => id === event.target.value)
              if (place) updateDraft({ position: place.position, name: place.name.slice(0, NAME_MAX) })
            }}
          >
            <option value="">Choisir…</option>
            {PLACES.map((place) => <option key={place.id} value={place.id}>{place.name}</option>)}
          </select>
        </label>
      )}
      <label className="field">
        Nom (facultatif)
        <input
          type="text"
          value={draft.name}
          maxLength={NAME_MAX}
          placeholder={isReturn ? 'Mon logement, mon car…' : 'Devant Lamp Fall'}
          onChange={(event) => updateDraft({ name: event.target.value })}
        />
      </label>
      {isReturn ? (
        <div className="chips">
          {SUGGESTIONS.map((name) => (
            <button key={name} type="button" className="chip" aria-pressed={draft.name === name} onClick={() => updateDraft({ name })}>
              {name}
            </button>
          ))}
        </div>
      ) : (
        <label className="field">
          Jour et heure, à l’heure de Touba (facultatif)
          <input type="datetime-local" value={draft.when} onChange={(event) => updateDraft({ when: event.target.value })} />
        </label>
      )}
      <button type="submit" className="go" disabled={!draft.position}>Enregistrer</button>
    </form>
  )
}
