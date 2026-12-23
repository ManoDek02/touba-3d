import { saveQuality } from '../state/quality'
import { useAppStore } from '../state/store'

export function QualityPicker() {
  const { quality, setQuality } = useAppStore()
  return (
    <label className="quality">
      <input
        type="checkbox"
        checked={quality === 'high'}
        onChange={(event) => {
          const next = event.target.checked ? 'high' : 'low'
          saveQuality(next)
          setQuality(next)
        }}
      />
      <span>
        Affichage détaillé
        <small>À désactiver si la carte est lente ou si la batterie baisse vite.</small>
      </span>
    </label>
  )
}
