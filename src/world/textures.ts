import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three'
import { Random, TAU } from './math'

export type Draw = (context: CanvasRenderingContext2D, width: number, height: number) => void

export function canvasTexture(width: number, height: number, draw: Draw): CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Canvas drawing is unavailable')
  draw(context, width, height)
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

export function redraw(texture: CanvasTexture, draw: Draw): void {
  const canvas = texture.image as HTMLCanvasElement
  const context = canvas.getContext('2d')
  if (!context) return
  context.setTransform(1, 0, 0, 1, 0, 0)
  context.clearRect(0, 0, canvas.width, canvas.height)
  draw(context, canvas.width, canvas.height)
  texture.needsUpdate = true
}

function tiling(size: number, draw: Draw): CanvasTexture {
  const texture = canvasTexture(size, size, draw)
  texture.wrapS = texture.wrapT = RepeatWrapping
  return texture
}

export function glowTexture(): CanvasTexture {
  return canvasTexture(128, 128, (context, size) => {
    const gradient = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
    gradient.addColorStop(0, 'rgba(255,255,255,0.85)')
    gradient.addColorStop(0.18, 'rgba(255,255,255,0.36)')
    gradient.addColorStop(0.5, 'rgba(255,255,255,0.09)')
    gradient.addColorStop(1, 'rgba(255,255,255,0)')
    context.fillStyle = gradient
    context.fillRect(0, 0, size, size)
  })
}

export function plankTexture(): CanvasTexture {
  return tiling(512, (context, size) => {
    const random = new Random(11)
    const rows = 6
    const height = size / rows
    for (let row = 0; row < rows; row++) {
      const seam = random.range(0.2, 0.8) * size
      for (const [start, end] of [[0, seam], [seam, size]] as const) {
        const light = random.range(62, 82)
        context.fillStyle = `hsl(${random.range(22, 30)} 34% ${light}%)`
        context.fillRect(start, row * height, end - start, height)
        for (let i = 0; i < 9; i++) {
          context.strokeStyle = `rgba(70,35,15,${random.range(0.04, 0.13)})`
          context.lineWidth = random.range(1, 2.5)
          const y = row * height + random.range(4, height - 4)
          context.beginPath()
          context.moveTo(start, y)
          context.bezierCurveTo(start + 60, y + random.range(-6, 6), end - 60, y + random.range(-6, 6), end, y)
          context.stroke()
        }
        context.fillStyle = 'rgba(35,15,10,0.55)'
        context.fillRect(end - 2, row * height, 3, height)
        context.beginPath()
        context.arc(start + 12, row * height + height / 2, 2.6, 0, TAU)
        context.fill()
      }
      context.fillStyle = 'rgba(35,15,10,0.6)'
      context.fillRect(0, row * height, size, 3)
      context.fillStyle = 'rgba(255,235,205,0.16)'
      context.fillRect(0, row * height + 3, size, 2)
    }
  })
}

export function tileTexture(): CanvasTexture {
  return tiling(512, (context, size) => {
    const random = new Random(5)
    context.fillStyle = '#4a4660'
    context.fillRect(0, 0, size, size)
    const cells = 4
    const cell = size / cells
    for (let y = 0; y < cells; y++)
      for (let x = 0; x < cells; x++) {
        context.fillStyle = `hsl(${random.range(238, 262)} 12% ${random.range(60, 76)}%)`
        context.beginPath()
        context.roundRect(x * cell + 4, y * cell + 4, cell - 8, cell - 8, 9)
        context.fill()
        context.strokeStyle = 'rgba(255,255,255,0.16)'
        context.lineWidth = 3
        context.beginPath()
        context.moveTo(x * cell + 12, y * cell + 7)
        context.lineTo((x + 1) * cell - 12, y * cell + 7)
        context.stroke()
        if (random.next() < 0.45) {
          context.strokeStyle = 'rgba(30,25,50,0.4)'
          context.lineWidth = 2
          context.beginPath()
          let px = x * cell + random.range(10, cell - 10)
          let py = y * cell + 6
          context.moveTo(px, py)
          for (let i = 0; i < 4; i++) {
            px += random.range(-16, 16)
            py += cell / 5
            context.lineTo(px, py)
          }
          context.stroke()
        }
      }
  })
}

export function plasterTexture(): CanvasTexture {
  return tiling(256, (context, size) => {
    const random = new Random(3)
    context.fillStyle = '#e8e4ea'
    context.fillRect(0, 0, size, size)
    for (let i = 0; i < 420; i++) {
      context.fillStyle = random.next() > 0.5 ? 'rgba(255,255,255,0.12)' : 'rgba(60,50,90,0.05)'
      context.beginPath()
      context.ellipse(random.range(0, size), random.range(0, size), random.range(4, 22), random.range(2, 9), random.range(0, 3), 0, TAU)
      context.fill()
    }
  })
}

export function wallpaperTexture(): CanvasTexture {
  return tiling(256, (context, size) => {
    context.fillStyle = '#e4e0ea'
    context.fillRect(0, 0, size, size)
    const half = size / 2
    for (let x = 0; x < 4; x++) {
      context.fillStyle = 'rgba(50,40,90,0.07)'
      if (x % 2 === 0) context.fillRect(x * (size / 4), 0, size / 4, size)
    }
    const motif = (x: number, y: number) => {
      context.save()
      context.translate(x, y)
      context.fillStyle = 'rgba(255,255,255,0.4)'
      for (let i = 0; i < 4; i++) {
        context.rotate(Math.PI / 2)
        context.beginPath()
        context.moveTo(0, -3)
        context.quadraticCurveTo(10, -14, 0, -27)
        context.quadraticCurveTo(-10, -14, 0, -3)
        context.fill()
      }
      context.fillStyle = 'rgba(50,40,90,0.2)'
      context.beginPath()
      context.arc(0, 0, 4, 0, TAU)
      context.fill()
      context.restore()
    }
    motif(half / 2, half / 2)
    motif(half * 1.5, half * 1.5)
  })
}

/** Sky seen through a pane. The mood tints it for night or day. */
export function windowTexture(night: boolean): CanvasTexture {
  return canvasTexture(256, 384, (context, width, height) => {
    const random = new Random(21)
    const sky = context.createLinearGradient(0, 0, 0, height)
    sky.addColorStop(0, night ? '#6a6a7a' : '#9cc4e8')
    sky.addColorStop(1, night ? '#f2f0ff' : '#ffe2ae')
    context.fillStyle = sky
    context.fillRect(0, 0, width, height)
    context.fillStyle = '#ffffff'
    if (night) for (let i = 0; i < 40; i++) context.fillRect(random.range(0, width), random.range(0, height * 0.6), 2, 2)
    context.beginPath()
    context.arc(width * 0.68, height * 0.27, 30, 0, TAU)
    context.fill()
    for (const [base, shade] of [[0.72, night ? '#a3a3b8' : '#a9b98a'], [0.83, night ? '#5f5f7c' : '#7a9a62']] as const) {
      context.fillStyle = shade
      context.beginPath()
      context.moveTo(0, height)
      for (let x = 0; x <= width; x += 16) context.lineTo(x, height * base - Math.sin(x * 0.028 + base * 20) * 22 - random.range(0, 6))
      context.lineTo(width, height)
      context.fill()
    }
  })
}
