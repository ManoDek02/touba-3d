import { useState } from 'react'
import { decodePosition } from '../domain/meetingCode'
import { DEFAULT_NAMES } from '../domain/personalPoint'
import { useAppStore } from '../state/store'

export function CodeEntry() {
  const setIncoming = useAppStore((state) => state.setIncoming)
  const [code, setCode] = useState('')
  const [failed, setFailed] = useState(false)
  return (
    <details className="code-entry">
      <summary>J’ai reçu un code de rendez-vous</summary>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          const position = decodePosition(code)
          setFailed(!position)
          if (position) setIncoming({ position, name: DEFAULT_NAMES.rdv })
        }}
      >
        <input
          type="text"
          value={code}
          onChange={(event) => {
            setCode(event.target.value)
            setFailed(false)
          }}
          placeholder="K7M 2QF"
          aria-label="Code de rendez-vous"
          aria-invalid={failed}
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          maxLength={10}
        />
        <button type="submit" className="secondary">Voir</button>
      </form>
      {failed && <p className="notice" role="alert">Ce code contient une erreur. Vérifiez les 6 caractères ; il n’y a jamais de 0, de 1, de I, de L ni de O.</p>}
    </details>
  )
}
