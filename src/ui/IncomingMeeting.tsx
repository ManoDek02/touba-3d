import { formatWhen, isPast, type PersonalPoint } from '../domain/personalPoint'
import { useAppStore } from '../state/store'

/** Rendez-vous reçu : rien n'est enregistré ni remplacé sans l'accord du visiteur. */
export function IncomingMeeting({ meeting }: { meeting: PersonalPoint | 'invalid' }) {
  const { acceptIncoming, setIncoming, points } = useAppStore()
  if (meeting === 'invalid') {
    return (
      <section className="card">
        <h2>Lien illisible</h2>
        <p>Ce lien de rendez-vous est incomplet. Demandez à votre proche de vous le renvoyer, ou de vous dicter le code.</p>
        <button type="button" className="go" onClick={() => setIncoming(null)}>Continuer vers la carte</button>
      </section>
    )
  }
  return (
    <section className="card">
      <p className="category point-tag" data-kind="rdv">Rendez-vous reçu</p>
      <h2>{meeting.name}</h2>
      {meeting.when && (
        <p className="summary">
          {formatWhen(meeting.when)}
          {isPast(meeting.when, new Date()) && <strong> (passé)</strong>}
        </p>
      )}
      <p>Vérifiez l’endroit sur la carte avant d’accepter.</p>
      {points.rdv && <p className="notice">Il remplacera votre rendez-vous actuel : {points.rdv.name}.</p>}
      <button type="button" className="go" onClick={acceptIncoming}>Accepter</button>
      <button type="button" className="secondary" onClick={() => setIncoming(null)}>Ignorer</button>
    </section>
  )
}
