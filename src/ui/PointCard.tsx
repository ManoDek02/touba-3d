import { useState } from 'react'
import { formatWhen, isPast, type PersonalPoint, type PointKind } from '../domain/personalPoint'
import { useAppStore } from '../state/store'
import { Icon, POINT_ICONS } from './icons'
import { ShareMeeting } from './ShareMeeting'

interface Props {
  kind: PointKind
  point: PersonalPoint
  onGo: () => void
}

export function PointCard({ kind, point, onGo }: Props) {
  const { select, startDraft, removePoint, storageFailed } = useAppStore()
  const [confirming, setConfirming] = useState(false)
  return (
    <article className="card">
      <button type="button" className="back" onClick={() => select(null)}>← Tous les lieux</button>
      <p className="category point-tag" data-kind={kind}>
        <Icon name={POINT_ICONS[kind]} size={16} />
        {kind === 'retour' ? 'Point de retour' : 'Rendez-vous'}
      </p>
      <h2>{point.name}</h2>
      {point.when && (
        <p className="summary">
          {formatWhen(point.when)}
          {isPast(point.when, new Date()) && <strong> (passé)</strong>}
        </p>
      )}
      {storageFailed && (
        <p className="notice" role="alert">
          Votre navigateur refuse d’enregistrer ce repère. Il disparaîtra quand vous fermerez la page :
          faites une capture d’écran, ou quittez la navigation privée.
        </p>
      )}
      <button type="button" className="go" onClick={onGo}>
        <Icon name="walk" />
        {kind === 'retour' ? 'Me ramener à pied' : 'Y aller à pied'}
      </button>
      {kind === 'rdv' && <ShareMeeting point={point} />}
      {kind === 'retour' && <p className="hint">Ce repère reste sur cet appareil : personne d’autre ne le voit.</p>}
      <div className="actions">
        <button type="button" className="secondary" onClick={() => startDraft(kind)}>Modifier</button>
        {confirming ? (
          <button type="button" className="danger" onClick={() => removePoint(kind)}>Confirmer la suppression</button>
        ) : (
          <button type="button" className="secondary" onClick={() => setConfirming(true)}>Supprimer</button>
        )}
      </div>
    </article>
  )
}
