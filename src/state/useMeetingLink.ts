import { useEffect } from 'react'
import { parseMeetingHash } from '../domain/personalPoint'
import { useAppStore } from './store'

/** Propose le rendez-vous contenu dans l'adresse, à l'ouverture ou si l'on suit un lien ensuite. */
export function useMeetingLink() {
  const setIncoming = useAppStore((state) => state.setIncoming)
  useEffect(() => {
    const read = () => {
      const meeting = parseMeetingHash(window.location.hash)
      if (!meeting) return
      // L'adresse redevient neutre : recharger la page ne reproposera pas le rendez-vous.
      history.replaceState(null, '', window.location.pathname + window.location.search)
      setIncoming(meeting)
    }
    read()
    window.addEventListener('hashchange', read)
    return () => window.removeEventListener('hashchange', read)
  }, [setIncoming])
}
