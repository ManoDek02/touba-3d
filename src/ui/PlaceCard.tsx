import { CATEGORIES, type Place } from '../domain/place'
import { CATEGORY_ICONS, Icon } from './icons'

interface Props {
  place: Place
  onClose: () => void
  onGo: () => void
  onMeet: () => void
}

export function PlaceCard({ place, onClose, onGo, onMeet }: Props) {
  return (
    <article className="card">
      <button type="button" className="back" onClick={onClose}>
        ← Tous les lieux
      </button>
      <p className="category" style={{ background: CATEGORIES[place.category].color }}>
        <Icon name={CATEGORY_ICONS[place.category]} size={16} />
        {CATEGORIES[place.category].label}
      </p>
      <h2>{place.name}</h2>
      <p className="summary">{place.summary}</p>
      <button type="button" className="go" onClick={onGo}>
        <Icon name="walk" />
        Y aller à pied
      </button>
      <button type="button" className="secondary" onClick={onMeet}>
        <Icon name="flag" />
        Se retrouver ici
      </button>
      {place.story?.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
      {place.toVerify && (
        <p className="to-verify">
          <strong>À vérifier.</strong> {place.toVerify}
        </p>
      )}
      <footer>
        Sources :
        <ul>
          {place.sources.map((source) => (
            <li key={source.url}>
              <a href={source.url} target="_blank" rel="noreferrer">
                {source.label}
              </a>
            </li>
          ))}
        </ul>
      </footer>
    </article>
  )
}
