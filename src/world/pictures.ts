import type { CanvasTexture } from 'three'
import { Random } from './math'
import { canvasTexture } from './textures'

/** Painted stairwells and doors, so arches read clearly from across a hall. */
export function stairPicture(direction: 'up' | 'down', tint: string): CanvasTexture {
  return canvasTexture(336, 464, (context, width, height) => {
    const middle = width / 2
    context.fillStyle = '#120f26'
    context.fillRect(0, 0, width, height)
    const steps = 9
    for (let i = 0; i < steps; i++) {
      const near = direction === 'up' ? i : steps - 1 - i
      const t = near / steps
      const next = (near + 1) / steps
      const span = width * (1 - t * 0.55)
      const y = direction === 'up' ? height * (1 - t * 0.72) : height * (0.5 + (1 - t) * 0.5)
      const nextY = direction === 'up' ? height * (1 - next * 0.72) : height * (0.5 + (1 - next) * 0.5)
      const light = direction === 'up' ? 24 + t * 52 : 62 - t * 44
      context.fillStyle = `hsl(28 32% ${light}%)`
      context.fillRect(middle - span / 2, nextY, span, y - nextY + 1)
      context.fillStyle = `hsl(32 45% ${Math.min(90, light + 16)}%)`
      context.fillRect(middle - span / 2, nextY, span, Math.max(4, (y - nextY) * 0.28))
    }
    const glow = context.createRadialGradient(middle, direction === 'up' ? height * 0.12 : height * 0.5, 4, middle, direction === 'up' ? height * 0.12 : height * 0.5, height * 0.62)
    glow.addColorStop(0, tint)
    glow.addColorStop(1, 'rgba(0,0,0,0)')
    context.globalCompositeOperation = 'screen'
    context.fillStyle = glow
    context.fillRect(0, 0, width, height)
    context.globalCompositeOperation = 'source-over'
    context.fillStyle = '#fff6df'
    context.strokeStyle = '#2b1d38'
    context.lineWidth = 10
    context.lineJoin = 'round'
    const flip = direction === 'up' ? 1 : -1
    const y = height * 0.42
    context.beginPath()
    context.moveTo(middle, y - 62 * flip)
    context.lineTo(middle + 56, y)
    context.lineTo(middle + 22, y)
    context.lineTo(middle + 22, y + 58 * flip)
    context.lineTo(middle - 22, y + 58 * flip)
    context.lineTo(middle - 22, y)
    context.lineTo(middle - 56, y)
    context.closePath()
    context.stroke()
    context.fill()
  })
}

export function exitPicture(): CanvasTexture {
  return canvasTexture(336, 464, (context, width, height) => {
    const random = new Random(4)
    const sky = context.createLinearGradient(0, 0, 0, height)
    sky.addColorStop(0, '#1c2358')
    sky.addColorStop(0.62, '#8f6fa8')
    sky.addColorStop(1, '#ffb56b')
    context.fillStyle = sky
    context.fillRect(0, 0, width, height)
    context.fillStyle = '#fff4d8'
    for (let i = 0; i < 30; i++) context.fillRect(random.range(0, width), random.range(0, height * 0.45), 3, 3)
    context.beginPath()
    context.arc(width * 0.7, height * 0.22, 30, 0, Math.PI * 2)
    context.fill()
    for (const [base, color] of [[0.66, '#4a3f7a'], [0.76, '#2f3a5e']] as const) {
      context.fillStyle = color
      context.beginPath()
      context.moveTo(0, height)
      for (let x = 0; x <= width; x += 12) context.lineTo(x, height * base - Math.sin(x * 0.03 + base * 9) * 20)
      context.lineTo(width, height)
      context.fill()
    }
    context.fillStyle = '#e2b888'
    context.beginPath()
    context.moveTo(width * 0.24, height)
    context.quadraticCurveTo(width * 0.6, height * 0.88, width * 0.5, height * 0.77)
    context.lineTo(width * 0.54, height * 0.77)
    context.quadraticCurveTo(width * 0.78, height * 0.9, width * 0.76, height)
    context.fill()
  })
}
