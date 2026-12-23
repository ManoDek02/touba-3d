import { PLACES } from '../data/places'
import { TOURS } from '../data/tour'
import { useAppStore } from '../state/store'
import { Icon } from './icons'

export function TourBar({ step }: { step: number }) {
  const { tour, goToTourStep, tourPaused, setTourPaused, select } = useAppStore()
  const { title, steps } = TOURS[tour]
  const place = PLACES.find(({ id }) => id === steps[step])
  if (!place) return null
  return (
    <section className="tour" aria-label="Visite guidée">
      <div className="tour-text" aria-live="polite" key={place.id}>
        <small>{title} · étape {step + 1} sur {steps.length}</small>
        <h2>{place.name}</h2>
        <p>{place.summary}</p>
      </div>
      <div className="tour-controls">
        <button type="button" className="round" aria-label="Étape précédente" disabled={step === 0} onClick={() => goToTourStep(step - 1)}>
          <Icon name="previous" />
        </button>
        <button type="button" className="round is-main" aria-label={tourPaused ? 'Reprendre la visite' : 'Mettre en pause'} onClick={() => setTourPaused(!tourPaused)}>
          <Icon name={tourPaused ? 'play' : 'pause'} />
        </button>
        <button type="button" className="round" aria-label={step + 1 < steps.length ? 'Étape suivante' : 'Terminer la visite'} onClick={() => goToTourStep(step + 1)}>
          <Icon name="next" />
        </button>
        <button type="button" className="text-button" onClick={() => select(place.id)}>Lire son histoire</button>
        <button type="button" className="round" aria-label="Quitter la visite" onClick={() => goToTourStep(null)}>
          <Icon name="close" />
        </button>
      </div>
    </section>
  )
}
