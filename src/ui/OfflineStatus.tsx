import { useEffect, useState } from 'react'
import { install, needsManualInstall } from '../offline/install'
import { applyUpdate, retryOffline } from '../offline/register'
import { useAppStore } from '../state/store'
import { Icon } from './icons'

function useOnline() {
  const [online, setOnline] = useState(() => navigator.onLine)
  useEffect(() => {
    const update = () => setOnline(navigator.onLine)
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    return () => {
      window.removeEventListener('online', update)
      window.removeEventListener('offline', update)
    }
  }, [])
  return online
}

/** Dit clairement au visiteur s'il peut compter sur la carte sans réseau. */
export function OfflineStatus() {
  const { offline, updateReady, canInstall } = useAppStore()
  const online = useOnline()
  if (offline.state === 'unsupported') return null
  return (
    <section className="offline" data-state={offline.state} aria-label="Utilisation sans réseau">
      <p role="status">
        <Icon name={offline.state === 'ready' ? 'check' : 'download'} />
        <span>
          {offline.state === 'ready' && (
            <>
              <strong>{online ? 'Prête à fonctionner sans réseau' : 'Vous êtes hors ligne'}</strong>
              <small>Carte, itinéraires et repères restent disponibles.</small>
            </>
          )}
          {offline.state === 'preparing' && (
            <>
              <strong>Préparation hors ligne : {offline.percent} %</strong>
              <small>Gardez la page ouverte jusqu’à la fin.</small>
            </>
          )}
          {offline.state === 'incomplete' && (
            <>
              <strong>Pas encore prête sans réseau</strong>
              <small>Le téléchargement reprendra là où il s’est arrêté.</small>
            </>
          )}
        </span>
      </p>
      {offline.state === 'incomplete' && online && (
        <button type="button" className="secondary" onClick={retryOffline}>Reprendre maintenant</button>
      )}
      {updateReady && (
        <button type="button" className="secondary" onClick={applyUpdate}>Installer la nouvelle version</button>
      )}
      {canInstall && (
        <button type="button" className="secondary" onClick={() => void install()}>Ajouter à l’écran d’accueil</button>
      )}
      {offline.state === 'ready' && needsManualInstall() && (
        <p className="hint">
          Sur iPhone, touchez Partager puis « Sur l’écran d’accueil ». Faites-le avant d’enregistrer vos
          repères, et ouvrez ensuite Touba 3D depuis cette icône.
        </p>
      )}
    </section>
  )
}
