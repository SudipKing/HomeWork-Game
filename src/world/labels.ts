import type { CanvasTexture } from 'three'
import type { Task, TaskKind } from '../contract/course'
import { TAU } from './math'
import { AMBER, INK, PARCHMENT, TEAL } from './palette'
import { dueLabel, isOverdue, minutesLabel, wrapText } from './text'
import { canvasTexture, redraw } from './textures'

const FACE = '"Avenir Next", "Nunito", "Segoe UI", system-ui, sans-serif'
const TEAL_DARK = '#1c7f69'
const EMBER_DARK = '#b93622'

type Context = CanvasRenderingContext2D

function font(context: Context, size: number, weight = 800): void {
  context.font = `${weight} ${size}px ${FACE}`
}

interface Block {
  x: number
  y: number
  width: number
  height: number
  align?: CanvasTextAlign
  weight?: number
  spacing?: number
}

/** Draws text as large as fits the block, down to `minSize`, then truncates. */
function textBlock(context: Context, text: string, block: Block, maxSize: number, minSize: number): void {
  const spacing = block.spacing ?? 1.14
  let size = maxSize
  let lines: string[] = []
  for (; ; size -= 2) {
    font(context, size, block.weight)
    const room = Math.max(1, Math.floor(block.height / (size * spacing)))
    lines = wrapText(text, block.width, room, (value) => context.measureText(value).width)
    const cut = lines.at(-1)?.endsWith('…') || splitsWord(text, lines)
    if (!cut || size - 2 < minSize) break
  }
  context.textAlign = block.align ?? 'left'
  context.textBaseline = 'middle'
  const x = block.align === 'center' ? block.x + block.width / 2 : block.x
  const top = block.y + (block.height - lines.length * size * spacing) / 2
  lines.forEach((line, i) => context.fillText(line, x, top + (i + 0.5) * size * spacing))
}

function splitsWord(text: string, lines: string[]): boolean {
  return lines.join(' ') !== text.trim().split(/\s+/).join(' ')
}

const KINDS: Record<TaskKind, { label: string; color: string }> = {
  reading: { label: 'Reading', color: '#3f7f9c' },
  homework: { label: 'Homework', color: '#b8692a' },
  quiz: { label: 'Quiz', color: '#8a4b9c' },
  project: { label: 'Project', color: '#37609e' },
  lab: { label: 'Lab', color: '#3c8a5b' },
  discussion: { label: 'Discussion', color: '#b04a68' },
  study: { label: 'Study', color: '#6a6296' },
}

function kindIcon(context: Context, kind: TaskKind, x: number, y: number): void {
  context.save()
  context.translate(x, y)
  context.strokeStyle = context.fillStyle = '#ffffff'
  context.lineWidth = 5
  context.lineCap = context.lineJoin = 'round'
  context.beginPath()
  switch (kind) {
    case 'reading':
      context.moveTo(0, -10)
      context.quadraticCurveTo(-12, -18, -22, -12)
      context.lineTo(-22, 13)
      context.quadraticCurveTo(-10, 8, 0, 15)
      context.quadraticCurveTo(10, 8, 22, 13)
      context.lineTo(22, -12)
      context.quadraticCurveTo(12, -18, 0, -10)
      context.lineTo(0, 15)
      break
    case 'homework':
      context.moveTo(-16, 17)
      context.lineTo(-13, 5)
      context.lineTo(10, -18)
      context.lineTo(19, -9)
      context.lineTo(-4, 14)
      context.closePath()
      break
    case 'quiz':
      context.arc(0, -8, 9, Math.PI, TAU * 0.35)
      context.lineTo(0, 7)
      context.moveTo(0, 17)
      context.lineTo(0, 17.5)
      break
    case 'project':
      for (const [px, py] of [[-14, 8], [14, 8], [0, -14]] as const) {
        context.moveTo(px + 7, py)
        context.arc(px, py, 7, 0, TAU)
      }
      context.moveTo(-10, 1)
      context.lineTo(-4, -8)
      context.moveTo(10, 1)
      context.lineTo(4, -8)
      break
    case 'lab':
      context.moveTo(-6, -18)
      context.lineTo(-6, -4)
      context.lineTo(-17, 15)
      context.lineTo(17, 15)
      context.lineTo(6, -4)
      context.lineTo(6, -18)
      context.moveTo(-11, 5)
      context.lineTo(11, 5)
      break
    case 'discussion':
      context.roundRect(-20, -16, 40, 26, 9)
      context.moveTo(-8, 10)
      context.lineTo(-13, 20)
      context.lineTo(3, 10)
      break
    case 'study':
      context.arc(0, -4, 13, Math.PI * 0.8, Math.PI * 2.2)
      context.lineTo(7, 14)
      context.lineTo(-7, 14)
      context.closePath()
  }
  context.stroke()
  context.restore()
}

const NOTE = { width: 448, height: 512 }

function drawNote(task: Task, done: boolean): (context: Context, width: number, height: number) => void {
  return (context, width, height) => {
    const late = !done && isOverdue(task.due)
    const kind = KINDS[task.kind]
    context.fillStyle = done ? '#cfe6d8' : late ? '#ffe3d6' : '#fbf3df'
    context.fillRect(0, 0, width, height)
    if (task.kind === 'project' && !done && !late) {
      context.fillStyle = '#e3ecf7'
      context.fillRect(0, 0, width, height)
      context.strokeStyle = 'rgba(55,96,158,0.13)'
      context.lineWidth = 2
      for (let i = 32; i < height; i += 32) {
        context.strokeRect(-4, i, width + 8, 32)
        context.strokeRect(i, -4, 32, height + 8)
      }
    }
    context.fillStyle = done ? '#7fae98' : kind.color
    context.fillRect(0, 0, width, 92)
    kindIcon(context, task.kind, 48, 47)
    context.fillStyle = '#ffffff'
    textBlock(context, kind.label, { x: 88, y: 18, width: width - 110, height: 60 }, 40, 24)

    context.fillStyle = done ? '#4c6f61' : '#2b2340'
    textBlock(context, task.title, { x: 28, y: 106, width: width - 56, height: 226, spacing: 1.1 }, 54, 30)

    const strip = done ? TEAL_DARK : late ? EMBER_DARK : '#2b2340'
    context.fillStyle = strip
    context.beginPath()
    context.roundRect(20, 348, width - 40, 144, 18)
    context.fill()
    if (done) {
      context.strokeStyle = '#ffffff'
      context.lineWidth = 15
      context.lineCap = context.lineJoin = 'round'
      context.beginPath()
      context.moveTo(64, 422)
      context.lineTo(92, 450)
      context.lineTo(142, 390)
      context.stroke()
      context.fillStyle = '#ffffff'
      textBlock(context, 'Done', { x: 172, y: 366, width: width - 210, height: 108 }, 78, 40)
      return
    }
    context.fillStyle = late ? '#ffffff' : AMBER
    const due = task.due ? `${late ? 'Late' : 'Due'} ${dueLabel(task.due)}` : 'No due date'
    textBlock(context, due, { x: 40, y: 358, width: width - 80, height: 66, align: 'center' }, 44, 26)
    context.fillStyle = '#ffffff'
    textBlock(context, `Takes ${minutesLabel(task.minutes)}`, { x: 40, y: 424, width: width - 80, height: 58, align: 'center', weight: 700 }, 38, 24)
  }
}

export function noteTexture(task: Task, done: boolean): CanvasTexture {
  return canvasTexture(NOTE.width, NOTE.height, drawNote(task, done))
}

export function updateNote(texture: CanvasTexture, task: Task, done: boolean): void {
  redraw(texture, drawNote(task, done))
}

export type DoorState = 'open' | 'late' | 'cleared' | 'free'

export interface DoorSign {
  week: number
  topic: string
  done: number
  total: number
  state: DoorState
  current: boolean
}

function drawDoorSign(sign: DoorSign): (context: Context, width: number, height: number) => void {
  return (context, width, height) => {
    const cleared = sign.state === 'cleared'
    context.fillStyle = cleared ? '#d3efe2' : PARCHMENT
    context.fillRect(0, 0, width, height)
    const band = cleared ? TEAL_DARK : sign.state === 'late' ? EMBER_DARK : INK
    context.fillStyle = band
    context.fillRect(0, 0, 176, height)
    context.fillStyle = '#ffffff'
    textBlock(context, 'WEEK', { x: 8, y: 22, width: 160, height: 44, align: 'center' }, 38, 20)
    context.fillStyle = cleared ? '#ffffff' : AMBER
    textBlock(context, String(sign.week), { x: 8, y: 66, width: 160, height: 138, align: 'center' }, 138, 60)

    context.fillStyle = '#2b2340'
    textBlock(context, sign.topic || 'Class work', { x: 200, y: 14, width: width - 220, height: 136, spacing: 1.06 }, 58, 32)
    const status =
      sign.state === 'free' ? 'Nothing due' : cleared ? 'Cleared' : `${sign.done} of ${sign.total} done`
    context.fillStyle = cleared ? TEAL_DARK : sign.state === 'late' ? EMBER_DARK : '#6b6180'
    textBlock(context, sign.current && !cleared ? `This week · ${status}` : status, { x: 200, y: 152, width: width - 220, height: 50 }, 38, 24)
    if (sign.current) {
      context.strokeStyle = AMBER
      context.lineWidth = 14
      context.strokeRect(7, 7, width - 14, height - 14)
    }
  }
}

export function doorSignTexture(sign: DoorSign): CanvasTexture {
  return canvasTexture(600, 220, drawDoorSign(sign))
}

export function updateDoorSign(texture: CanvasTexture, sign: DoorSign): void {
  redraw(texture, drawDoorSign(sign))
}

type PlaqueStyle = 'ink' | 'parchment'

function drawPlaque(text: string, detail: string, style: PlaqueStyle): (context: Context, width: number, height: number) => void {
  return (context, width, height) => {
    context.fillStyle = style === 'ink' ? INK : PARCHMENT
    context.fillRect(0, 0, width, height)
    context.strokeStyle = style === 'ink' ? AMBER : '#b98d4f'
    context.lineWidth = 6
    context.strokeRect(12, 12, width - 24, height - 24)
    context.fillStyle = style === 'ink' ? PARCHMENT : '#2b2340'
    textBlock(context, text, { x: 32, y: 24, width: width - 64, height: detail ? 112 : 172, align: 'center', spacing: 1.05 }, 88, 34)
    if (!detail) return
    context.fillStyle = style === 'ink' ? AMBER : '#7a5a35'
    textBlock(context, detail, { x: 32, y: 136, width: width - 64, height: 56, align: 'center', weight: 700 }, 42, 24)
  }
}

export function plaqueTexture(text: string, detail: string, style: PlaqueStyle = 'ink', aspect = 3): CanvasTexture {
  return canvasTexture(Math.round(220 * aspect), 220, drawPlaque(text, detail, style))
}

export function updatePlaque(texture: CanvasTexture, text: string, detail: string, style: PlaqueStyle = 'ink'): void {
  redraw(texture, drawPlaque(text, detail, style))
}

function drawHouseSign(code: string, title: string, score: number): (context: Context, width: number, height: number) => void {
  return (context, width, height) => {
    const gold = score === 100
    context.fillStyle = gold ? '#ffd166' : PARCHMENT
    context.fillRect(0, 0, width, height)
    context.strokeStyle = gold ? '#9a5f10' : '#6b4229'
    context.lineWidth = 10
    context.strokeRect(14, 14, width - 28, height - 28)
    context.fillStyle = '#2b2340'
    textBlock(context, code, { x: 34, y: 26, width: width - 68, height: 124, align: 'center' }, 118, 48)
    context.fillStyle = '#4a3a5c'
    textBlock(context, title, { x: 34, y: 150, width: width - 68, height: 106, align: 'center', weight: 700, spacing: 1.04 }, 58, 38)
    context.fillStyle = 'rgba(43,35,64,0.2)'
    context.beginPath()
    context.roundRect(44, 268, width - 88, 24, 12)
    context.fill()
    if (score > 0) {
      context.fillStyle = gold ? '#fff3c4' : '#2ba387'
      context.beginPath()
      context.roundRect(44, 268, Math.max(24, ((width - 88) * score) / 100), 24, 12)
      context.fill()
    }
  }
}

export function houseSignTexture(code: string, title: string, score: number): CanvasTexture {
  return canvasTexture(640, 320, drawHouseSign(code, title, score))
}

export function updateHouseSign(texture: CanvasTexture, code: string, title: string, score: number): void {
  redraw(texture, drawHouseSign(code, title, score))
}

export interface RugFace {
  code: string
  caption: string
  progress: number
  color: string
}

function drawRug(face: RugFace): (context: Context, size: number) => void {
  return (context, size) => {
    const middle = size / 2
    const disc = (radius: number, color: string) => {
      context.fillStyle = color
      context.beginPath()
      context.arc(middle, middle, radius, 0, TAU)
      context.fill()
    }
    disc(middle - 2, face.color)
    disc(middle - 24, PARCHMENT)
    disc(middle - 34, face.color)
    context.strokeStyle = 'rgba(244,234,210,0.55)'
    context.lineWidth = 5
    const count = 24
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * TAU
      context.save()
      context.translate(middle + Math.cos(angle) * (middle - 66), middle + Math.sin(angle) * (middle - 66))
      context.rotate(angle + Math.PI / 4)
      context.strokeRect(-11, -11, 22, 22)
      context.restore()
    }
    disc(middle - 100, INK)
    context.lineWidth = 26
    context.strokeStyle = 'rgba(244,234,210,0.16)'
    context.beginPath()
    context.arc(middle, middle, middle - 132, 0, TAU)
    context.stroke()
    if (face.progress > 0) {
      context.strokeStyle = TEAL
      context.lineCap = 'round'
      context.beginPath()
      context.arc(middle, middle, middle - 132, -Math.PI / 2, -Math.PI / 2 + TAU * face.progress)
      context.stroke()
    }
    context.fillStyle = PARCHMENT
    textBlock(context, face.code, { x: middle - 200, y: middle - 110, width: 400, height: 130, align: 'center' }, 108, 40)
    context.fillStyle = AMBER
    textBlock(context, face.caption, { x: middle - 180, y: middle + 26, width: 360, height: 70, align: 'center', weight: 700 }, 46, 28)
  }
}

export function rugTexture(face: RugFace): CanvasTexture {
  return canvasTexture(1024, 1024, drawRug(face))
}

export function updateRug(texture: CanvasTexture, face: RugFace): void {
  redraw(texture, drawRug(face))
}

export function runeTexture(): CanvasTexture {
  return canvasTexture(1024, 1024, (context, size) => {
    const middle = size / 2
    context.strokeStyle = '#ffffff'
    context.lineWidth = 9
    for (const radius of [middle - 12, middle - 92, 170]) {
      context.beginPath()
      context.arc(middle, middle, radius, 0, TAU)
      context.stroke()
    }
    context.lineWidth = 6
    context.beginPath()
    for (let i = 0; i <= 7; i++) {
      const angle = ((i * 3) / 7) * TAU - Math.PI / 2
      const x = middle + Math.cos(angle) * (middle - 92)
      const y = middle + Math.sin(angle) * (middle - 92)
      if (i === 0) context.moveTo(x, y)
      else context.lineTo(x, y)
    }
    context.stroke()
    context.fillStyle = '#ffffff'
    font(context, 54, 700)
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    const marks = ['A', '?', 'B', '√', 'C', '∑', 'D', '!', 'F', 'π', '+', '?', '∞', '%']
    marks.forEach((mark, i) => {
      context.save()
      context.translate(middle, middle)
      context.rotate((i / marks.length) * TAU)
      context.fillText(mark, 0, -(middle - 52))
      context.restore()
    })
  })
}


const TAG = { width: 512, height: 150 }

function drawTag(title: string, color: string): (context: Context, width: number, height: number) => void {
  return (context, width, height) => {
    context.clearRect(0, 0, width, height)
    context.fillStyle = PARCHMENT
    context.beginPath()
    context.roundRect(8, 8, width - 16, height - 36, 30)
    context.moveTo(width / 2 - 22, height - 30)
    context.lineTo(width / 2, height - 4)
    context.lineTo(width / 2 + 22, height - 30)
    context.fill()
    context.strokeStyle = color
    context.lineWidth = 9
    context.beginPath()
    context.roundRect(13, 13, width - 26, height - 46, 26)
    context.stroke()
    context.fillStyle = '#2b2340'
    textBlock(context, title.trim() || 'Untitled', { x: 32, y: 20, width: width - 64, height: height - 60, align: 'center', spacing: 1.04 }, 52, 34)
  }
}

export function tagTexture(title: string, color: string): CanvasTexture {
  return canvasTexture(TAG.width, TAG.height, drawTag(title, color))
}

export function updateTag(texture: CanvasTexture, title: string, color: string): void {
  redraw(texture, drawTag(title, color))
}
