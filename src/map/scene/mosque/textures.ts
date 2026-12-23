import * as THREE from 'three'

/** Générateur pseudo-aléatoire à graine fixe : la mosquée est identique à chaque visite. */
export function createRandom(seed: number) {
  let state = seed
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 2 ** 32
  }
}

type Draw = (ctx: CanvasRenderingContext2D, width: number, height: number) => void

/** Texture dessinée à la volée : rien à télécharger, et donc rien à perdre hors ligne. */
function texture(width: number, height: number, draw: Draw) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  draw(canvas.getContext('2d')!, width, height)
  const result = new THREE.CanvasTexture(canvas)
  result.wrapS = result.wrapT = THREE.RepeatWrapping
  result.colorSpace = THREE.SRGBColorSpace
  result.anisotropy = 8
  return result
}

/** Parement de marbre : 8 m de côté, en assises de 1 m. */
export function marble(tones: readonly string[], joint: string, seed: number) {
  return texture(512, 512, (ctx, size) => {
    const random = createRandom(seed)
    const row = size / 8
    for (let y = 0; y < 8; y++) {
      const width = size / 5
      for (let x = -1; x < 5; x++) {
        const left = x * width + (y % 2) * (width / 2)
        // La dalle coupée par le bord doit être la même de chaque côté.
        ctx.fillStyle = tones[(((x + 5) % 5) * 7 + y * 3 + Math.floor((y * 13) / 5)) % tones.length]
        ctx.fillRect(left, y * row, width, row)
        ctx.strokeStyle = joint
        ctx.lineWidth = 2
        ctx.strokeRect(left, y * row, width, row)
      }
    }
    for (let i = 0; i < 90; i++) {
      ctx.strokeStyle = random() > 0.5 ? 'rgb(255 255 255 / 16%)' : 'rgb(120 60 50 / 12%)'
      ctx.lineWidth = 1 + random() * 3
      let [x, y] = [random() * size, random() * size]
      ctx.beginPath()
      ctx.moveTo(x, y)
      for (let k = 0; k < 4; k++) ctx.lineTo((x += (random() - 0.3) * 50), (y += (random() - 0.5) * 34))
      ctx.stroke()
    }
  })
}

/** Étoile à huit branches centrée en (x, y). */
function star(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number) {
  ctx.beginPath()
  for (let i = 0; i < 16; i++) {
    const r = i % 2 ? radius * 0.62 : radius
    const a = (i * Math.PI) / 8
    ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r)
  }
  ctx.closePath()
}

/** Claustra : treillis clair percé d'étoiles, dont `glass` donne la couleur. */
export function lattice(frame: string, glass: readonly string[]) {
  return texture(256, 256, (ctx, size) => {
    ctx.fillStyle = frame
    ctx.fillRect(0, 0, size, size)
    const step = size / 4
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 4; j++) {
        ctx.fillStyle = glass[(i + j * 2) % glass.length]
        star(ctx, (i + 0.5) * step, (j + 0.5) * step, step * 0.44)
        ctx.fill()
        ctx.fillStyle = glass[(i * 2 + j + 1) % glass.length]
        ctx.beginPath()
        ctx.arc(i * step, j * step, step * 0.13, 0, 7)
        ctx.arc((i + 1) * step, j * step, step * 0.13, 0, 7)
        ctx.fill()
      }
    }
  })
}

/** Une face de minaret : enduit crème, filets et colonne d'étoiles ajourées. */
export function minaretFace(base: string, hole: string) {
  return texture(128, 256, (ctx, width, height) => {
    ctx.fillStyle = base
    ctx.fillRect(0, 0, width, height)
    ctx.fillStyle = 'rgb(255 250 238 / 85%)'
    ctx.fillRect(0, 0, 9, height)
    ctx.fillRect(width - 9, 0, 9, height)
    ctx.strokeStyle = 'rgb(140 95 50 / 55%)'
    ctx.lineWidth = 2
    ctx.strokeRect(30, -4, width - 60, height + 8)
    ctx.fillStyle = hole
    for (let y = 0; y < 8; y++) {
      star(ctx, 50, y * 32 + 16, 11)
      ctx.fill()
      star(ctx, 78, y * 32 + 16, 11)
      ctx.fill()
      ctx.beginPath()
      ctx.arc(64, y * 32, 4.5, 0, 7)
      ctx.arc(64, (y + 1) * 32, 4.5, 0, 7)
      ctx.fill()
    }
  })
}

/** Frise de mosaïque géométrique. */
export function frieze(background: string, line: string, accent: string) {
  return texture(256, 128, (ctx, width, height) => {
    ctx.fillStyle = background
    ctx.fillRect(0, 0, width, height)
    ctx.strokeStyle = line
    ctx.lineWidth = 7
    for (let x = -128; x < width + 128; x += 64) {
      ctx.beginPath()
      ctx.moveTo(x, height)
      ctx.lineTo(x + 64, 0)
      ctx.moveTo(x + 64, height)
      ctx.lineTo(x, 0)
      ctx.stroke()
      ctx.fillStyle = accent
      star(ctx, x + 32, height / 2, 16)
      ctx.fill()
    }
    ctx.fillStyle = line
    ctx.fillRect(0, 0, width, 9)
    ctx.fillRect(0, height - 9, width, 9)
  })
}

/** Coupole : méridiens et rangées de tuiles vernissées. */
export function domeTiles(base: string, light: string, dark: string) {
  return texture(1024, 256, (ctx, width, height) => {
    ctx.fillStyle = base
    ctx.fillRect(0, 0, width, height)
    const random = createRandom(11)
    for (let x = 0; x < 128; x++) {
      for (let y = 0; y < 32; y++) {
        ctx.fillStyle = random() > 0.5 ? light : dark
        ctx.globalAlpha = random() * 0.28
        ctx.fillRect(x * 8, y * 8, 7, 7)
      }
    }
    ctx.globalAlpha = 0.5
    ctx.fillStyle = light
    for (let i = 0; i < 24; i++) ctx.fillRect((i * width) / 24 - 1.5, 0, 3, height)
    ctx.globalAlpha = 1
  })
}

/** Dallage du parvis : marbre clair et bandes de granit, sur 24 m de côté. */
export function paving() {
  return texture(1024, 1024, (ctx, size) => {
    const random = createRandom(5)
    const tile = size / 24
    for (let x = 0; x < 24; x++) {
      for (let y = 0; y < 24; y++) {
        const band = x % 12 < 2 || y % 12 < 2
        const diamond = Math.abs((x % 12) - 6.5) + Math.abs((y % 12) - 6.5) < 3
        const tones = band ? ['#bfa595', '#b79c8b', '#c6ae9f'] : diamond ? ['#cfc9c2', '#c6bfb8'] : ['#efe7da', '#e9dfd0', '#f3ece1']
        ctx.fillStyle = tones[Math.floor(random() * tones.length)]
        ctx.fillRect(x * tile, y * tile, tile, tile)
        ctx.strokeStyle = 'rgb(120 100 85 / 22%)'
        ctx.strokeRect(x * tile, y * tile, tile, tile)
      }
    }
  })
}
