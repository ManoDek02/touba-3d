import { useState } from 'react'
import { encodePosition, formatCode } from '../domain/meetingCode'
import { formatWhen, meetingLink, type PersonalPoint } from '../domain/personalPoint'
import { Icon } from './icons'
import { QrCode } from './QrCode'

const isLocal = () => ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname)

export function ShareMeeting({ point }: { point: PersonalPoint }) {
  const [message, setMessage] = useState('')
  const code = formatCode(encodePosition(point.position))
  const url = meetingLink(point, window.location.href)
  const text = `Rendez-vous à Touba : ${point.name}${point.when ? `, ${formatWhen(point.when)}` : ''}. Code Touba 3D : ${code}`

  const share = async () => {
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Rendez-vous à Touba', text, url })
        return
      }
      await navigator.clipboard.writeText(`${text}\n${url}`)
      setMessage('Message copié. Collez-le dans WhatsApp ou un SMS.')
    } catch (error) {
      // Fermer la fenêtre de partage n'est pas une erreur.
      if (error instanceof DOMException && error.name === 'AbortError') return
      setMessage('Le partage n’a pas marché. Dictez plutôt le code ci-dessus.')
    }
  }

  return (
    <section className="share">
      <h3>Inviter ses proches</h3>
      <p className="code" translate="no">{code}</p>
      <p className="hint">Dictez ce code au téléphone : vos proches le tapent dans Touba 3D, sur la page d’accueil.</p>
      <button type="button" className="secondary" onClick={() => void share()}>
        <Icon name="share" />
        Envoyer l’invitation
      </button>
      <p role="status" className="hint">{message}</p>
      <details>
        <summary>Afficher le QR code</summary>
        <QrCode text={url} label="QR code du rendez-vous" />
      </details>
      {isLocal() && (
        <p className="notice">
          Version de travail : le lien et le QR code ne marcheront chez vos proches qu’une fois Touba 3D en ligne.
        </p>
      )}
    </section>
  )
}
