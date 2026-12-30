import type { IsoDate } from '../contract/course'

/** Breaks text into lines that fit, splitting very long words and ending with an ellipsis when it runs out of room. */
export function wrapText(text: string, maxWidth: number, maxLines: number, measure: (text: string) => number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean)
  const lines: string[] = []
  let line = ''
  while (words.length > 0) {
    const word = words.shift()!
    const joined = line ? `${line} ${word}` : word
    if (measure(joined) <= maxWidth) {
      line = joined
      continue
    }
    if (line) {
      lines.push(line)
      line = ''
      words.unshift(word)
      continue
    }
    let cut = word.length - 1
    while (cut > 1 && measure(word.slice(0, cut)) > maxWidth) cut--
    lines.push(word.slice(0, Math.max(1, cut)))
    if (word.length > 1) words.unshift(word.slice(Math.max(1, cut)))
  }
  if (line) lines.push(line)
  if (lines.length <= maxLines) return lines
  const shown = lines.slice(0, maxLines)
  let last = shown[maxLines - 1]!
  while (last.length > 1 && measure(`${last}…`) > maxWidth) last = last.slice(0, -1)
  shown[maxLines - 1] = `${last.trimEnd()}…`
  return shown
}

function localDate(date: IsoDate): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
  return match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : null
}

export function todayIso(now = new Date()): IsoDate {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

export function isOverdue(due: IsoDate | null, today = todayIso()): boolean {
  return due !== null && due < today
}

export function isCurrentWeek(start: IsoDate | null, now = new Date()): boolean {
  const from = start ? localDate(start) : null
  if (!from) return false
  const until = new Date(from)
  until.setDate(until.getDate() + 7)
  return now >= from && now < until
}

const shortDate = new Intl.DateTimeFormat('en', { weekday: 'short', month: 'short', day: 'numeric' })

export function dueLabel(due: IsoDate | null): string {
  const date = due ? localDate(due) : null
  return date ? shortDate.format(date) : 'No due date'
}

export function minutesLabel(minutes: number): string {
  const whole = Math.max(0, Math.round(minutes))
  if (whole < 60) return `${whole} min`
  const rest = whole % 60
  return rest === 0 ? `${Math.floor(whole / 60)} h` : `${Math.floor(whole / 60)} h ${rest} min`
}
