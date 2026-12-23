import { MOOD_KEYS, MOODS } from '../domain/mood'
import { useAppStore } from '../state/store'
import { Icon, MOOD_ICONS } from './icons'

export function MoodPicker() {
  const { mood, setMood } = useAppStore()
  return (
    <div className="moods" role="group" aria-label="Moment de la journée">
      {MOOD_KEYS.map((key) => (
        <button key={key} type="button" aria-pressed={mood === key} aria-label={MOODS[key]} title={MOODS[key]} onClick={() => setMood(key)}>
          <Icon name={MOOD_ICONS[key]} />
        </button>
      ))}
    </div>
  )
}
