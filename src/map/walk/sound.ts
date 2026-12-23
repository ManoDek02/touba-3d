import type { LocalPoint } from '../../domain/geo'

/**
 * Ambiance de la promenade, entièrement synthétisée : rien à télécharger.
 * Aucun son religieux, et le brouhaha n'imite aucune langue.
 */

export interface Heard {
  /** Vrai à l'instant où le pied se pose. */
  step: boolean
  onPaving: boolean
  /** Proximité de la foule et des véhicules, de 0 à 1. */
  crowd: number
  traffic: number
}

const STRIDE_M = 0.8
const NOISE_S = 4
/** Réglé pour qu'un petit haut-parleur soit audible sans jamais saturer. */
const VOLUME = 2.2
const MURMUR = { seconds: 8, rate: 22050, voices: 12 } as const

/** Vrai une fois par enjambée, d'après la distance parcourue avant et après ce pas. */
export const isFootfall = (before: number, after: number) => Math.floor(after / STRIDE_M) > Math.floor(before / STRIDE_M)

/** Volume de sources réparties autour du visiteur, de 0 à 1. `reach` : distance de moitié, en mètres. */
export function loudness(spot: LocalPoint, sources: readonly LocalPoint[], reach: number, full: number) {
  const total = sources.reduce((sum, [x, y]) => sum + 1 / (1 + ((x - spot[0]) ** 2 + (y - spot[1]) ** 2) / reach ** 2), 0)
  return Math.min(1, total / full)
}

function noise(context: BaseAudioContext) {
  const buffer = context.createBuffer(1, NOISE_S * context.sampleRate, context.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  return buffer
}

/** Conversations lointaines : des voix qui montent et descendent, sans aucun mot. */
function murmur(): Promise<AudioBuffer> {
  const { seconds, rate, voices } = MURMUR
  const context = new OfflineAudioContext(1, seconds * rate, rate)
  for (let v = 0; v < voices; v++) {
    const pitch = v % 3 === 0 ? 180 + Math.random() * 50 : 95 + Math.random() * 45
    const voice = context.createOscillator()
    voice.type = 'sawtooth'
    voice.frequency.value = pitch
    const level = context.createGain()
    level.gain.value = 0
    voice.connect(level)
    for (const [frequency, gain] of [[430 + Math.random() * 200, 1], [1100 + Math.random() * 500, 0.35]]) {
      const formant = context.createBiquadFilter()
      formant.type = 'bandpass'
      formant.frequency.value = frequency
      formant.Q.value = 4
      const share = context.createGain()
      share.gain.value = gain
      level.connect(formant).connect(share).connect(context.destination)
    }
    // Des syllabes par petites phrases, séparées de silences ; tout se tait au bord de la boucle.
    let time = 0.1 + Math.random() * 1.5
    while (time < seconds - 0.6) {
      const phrase = Math.min(seconds - 0.5, time + 0.7 + Math.random() * 1.8)
      while (time < phrase) {
        const length = 0.1 + Math.random() * 0.14
        voice.frequency.setTargetAtTime(pitch * (0.88 + Math.random() * 0.28), time, 0.05)
        level.gain.setTargetAtTime(0.1 + Math.random() * 0.12, time, 0.02)
        level.gain.setTargetAtTime(0.008, time + length * 0.6, 0.03)
        time += length
      }
      level.gain.setTargetAtTime(0, phrase, 0.04)
      time += 0.4 + Math.random() * 1.6
    }
    voice.start()
  }
  return context.startRendering()
}

/** Branche l'ambiance sur une sortie audio. Rend la fonction qui la fait suivre le visiteur. */
export async function createAmbience(context: BaseAudioContext, output: AudioNode): Promise<(heard: Heard) => void> {
  const hiss = noise(context)
  const loop = (buffer: AudioBuffer, frequency: number, volume: number) => {
    const source = context.createBufferSource()
    source.buffer = buffer
    source.loop = true
    const filter = context.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = frequency
    const gain = context.createGain()
    gain.gain.value = volume
    source.connect(filter).connect(gain).connect(output)
    source.start()
    return { filter, gain: gain.gain }
  }

  const wind = loop(hiss, 420, 0.055)
  // Deux rythmes lents qui ne tombent jamais ensemble : des rafales irrégulières.
  for (const [rate, depth, target] of [[0.07, 0.025, wind.gain], [0.113, 160, wind.filter.frequency]] as const) {
    const gust = context.createOscillator()
    gust.frequency.value = rate
    const amount = context.createGain()
    amount.gain.value = depth
    gust.connect(amount).connect(target)
    gust.start()
  }
  const engines = loop(hiss, 260, 0)
  const crowd = loop(await murmur(), 2600, 0)

  const footstep = (onPaving: boolean) => {
    const now = context.currentTime
    const source = context.createBufferSource()
    source.buffer = hiss
    const filter = context.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = (onPaving ? 1700 : 750) * (0.85 + Math.random() * 0.3)
    filter.Q.value = onPaving ? 1.3 : 0.6
    const gain = context.createGain()
    // Un claquement bref sur le marbre, un frottement étouffé sur le sable.
    const [peak, attack, fade] = onPaving ? [0.22, 0.003, 0.022] : [0.13, 0.025, 0.05]
    gain.gain.setValueAtTime(0, now)
    gain.gain.linearRampToValueAtTime(peak * (0.8 + Math.random() * 0.4), now + attack)
    gain.gain.setTargetAtTime(0, now + attack, fade)
    source.connect(filter).connect(gain).connect(output)
    source.start(now, Math.random() * (NOISE_S - 1), 0.4)
  }

  return ({ step, onPaving, crowd: people, traffic }) => {
    crowd.gain.setTargetAtTime(people * 0.5, context.currentTime, 0.4)
    engines.gain.setTargetAtTime(traffic * 0.25, context.currentTime, 0.3)
    if (step) footstep(onPaving)
  }
}

let listener: ((heard: Heard) => void) | null = null

/** Ce que le visiteur entend là où il se trouve. Sans effet tant que le son est coupé. */
export const walkSound = {
  get isOn() {
    return listener !== null
  },
  hear(heard: Heard) {
    listener?.(heard)
  },
}

/** À appeler pendant un appui : les navigateurs refusent le son autrement. Rend la fonction qui coupe tout. */
export function startSound(): () => void {
  const context = new AudioContext()
  void context.resume()
  const volume = context.createGain()
  volume.gain.value = 0
  volume.gain.setTargetAtTime(VOLUME, context.currentTime, 0.6)
  volume.connect(context.destination)
  let stopped = false
  void createAmbience(context, volume).then((hear) => {
    if (!stopped) listener = hear
  })
  const onVisibility = () => void (document.hidden ? context.suspend() : context.resume())
  document.addEventListener('visibilitychange', onVisibility)
  return () => {
    stopped = true
    listener = null
    document.removeEventListener('visibilitychange', onVisibility)
    void context.close()
  }
}
