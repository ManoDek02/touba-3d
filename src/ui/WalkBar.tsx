import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { canFollowPhone, followPhone, walkInput } from '../map/walk/input'
import { startSound } from '../map/walk/sound'
import { useAppStore } from '../state/store'
import { Icon } from './icons'
import { MoodPicker } from './MoodPicker'

const STICK_REACH_PX = 44

/** Manette tactile : on glisse le pouce dans la direction voulue. */
function Stick() {
  const [knob, setKnob] = useState({ x: 0, y: 0 })
  const move = (x: number, y: number) => {
    const scale = Math.min(1, STICK_REACH_PX / Math.max(1, Math.hypot(x, y)))
    setKnob({ x: x * scale, y: y * scale })
    walkInput.stick = { right: (x * scale) / STICK_REACH_PX, forward: (-y * scale) / STICK_REACH_PX }
  }
  const follow = (event: PointerEvent<HTMLDivElement>) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
    const box = event.currentTarget.getBoundingClientRect()
    move(event.clientX - box.left - box.width / 2, event.clientY - box.top - box.height / 2)
  }
  return (
    <div
      className="stick"
      aria-hidden="true"
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId)
        follow(event)
      }}
      onPointerMove={follow}
      onPointerUp={() => move(0, 0)}
      onPointerCancel={() => move(0, 0)}
    >
      <span style={{ translate: `${knob.x}px ${knob.y}px` }}><Icon name="walk" size={26} /></span>
    </div>
  )
}

type Following = 'off' | 'on' | 'refused'

export function WalkBar() {
  const stopWalk = useAppStore((state) => state.stopWalk)
  const [following, setFollowing] = useState<Following>('off')
  const silence = useRef<(() => void) | null>(null)
  const [sound, setSound] = useState(false)
  const release = useRef<(() => void) | null>(null)
  const mounted = useRef(true)
  const touch = window.matchMedia('(pointer: coarse)').matches

  useEffect(() => {
    mounted.current = true
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') stopWalk()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      mounted.current = false
      window.removeEventListener('keydown', onKey)
      release.current?.()
      silence.current?.()
    }
  }, [stopWalk])

  const toggleSound = () => {
    if (silence.current) {
      silence.current()
      silence.current = null
    } else {
      silence.current = startSound()
    }
    setSound(silence.current !== null)
  }

  const toggle = async () => {
    if (release.current) {
      release.current()
      release.current = null
      setFollowing('off')
      return
    }
    const stop = await followPhone()
    // Le visiteur a pu quitter la promenade pendant la demande d'accord.
    if (!mounted.current) return stop?.()
    release.current = stop
    setFollowing(stop ? 'on' : 'refused')
  }

  return (
    <>
      {touch && <Stick />}
      <section className="walk" aria-label="Promenade sur le parvis">
        <p aria-live="polite">
          {following === 'refused'
            ? 'Les capteurs du téléphone ne sont pas accessibles. Glissez le doigt pour regarder.'
            : touch
              ? 'La manette pour marcher, le doigt pour regarder.'
              : 'Flèches ou ZQSD pour marcher, souris enfoncée pour regarder.'}
        </p>
        <div className="walk-controls">
          <MoodPicker />
          <button type="button" className="round" aria-pressed={sound} aria-label="Son d’ambiance" title="Son d’ambiance" onClick={toggleSound}>
            <Icon name="sound" />
          </button>
          {canFollowPhone() && (
            <button type="button" className="round" aria-pressed={following === 'on'} aria-label="Regarder en bougeant le téléphone" title="Regarder en bougeant le téléphone" onClick={() => void toggle()}>
              <Icon name="phone" />
            </button>
          )}
          <button type="button" className="round is-main" aria-label="Quitter la promenade" title="Quitter la promenade" onClick={stopWalk}>
            <Icon name="close" />
          </button>
        </div>
      </section>
    </>
  )
}
