import type { IsoDate } from '../contract/course'

const DAY = 86_400_000

const parts = (date: IsoDate): [number, number, number] | null => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
  if (!match) return null
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])]
  const check = new Date(year, month - 1, day)
  return check.getMonth() === month - 1 && check.getDate() === day ? [year, month, day] : null
}

export function today(now = new Date()): IsoDate {
  const pad = (value: number): string => String(value).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

/** Whole days from one calendar date to another. Null when either is not a real date. */
export function daysBetween(from: IsoDate, to: IsoDate): number | null {
  const start = parts(from)
  const end = parts(to)
  if (!start || !end) return null
  return Math.round((Date.UTC(end[0], end[1] - 1, end[2]) - Date.UTC(start[0], start[1] - 1, start[2])) / DAY)
}

const dayFormat = new Intl.DateTimeFormat('en', { weekday: 'short', month: 'short', day: 'numeric' })

export function formatDate(date: IsoDate | null): string {
  const value = date ? parts(date) : null
  return value ? dayFormat.format(new Date(value[0], value[1] - 1, value[2])) : 'No date'
}

const weekdayFormat = new Intl.DateTimeFormat('en', { weekday: 'long' })

/** "today", "Friday" when it is within six days, otherwise "Fri, Jan 30". */
export function dayName(date: IsoDate, from: IsoDate, alwaysWeekday = false): string {
  const value = parts(date)
  const days = daysBetween(from, date)
  if (!value || days === null) return date
  const weekday = weekdayFormat.format(new Date(value[0], value[1] - 1, value[2]))
  if (alwaysWeekday) return weekday
  if (days === 0) return 'today'
  if (days === 1) return 'tomorrow'
  if (days === -1) return 'yesterday'
  return Math.abs(days) < 7 ? weekday : formatDate(date)
}

export function relativeDay(date: IsoDate | null, from: IsoDate): string {
  const days = date ? daysBetween(from, date) : null
  if (days === null) return ''
  if (days === 0) return 'today'
  if (days === 1) return 'tomorrow'
  if (days > 1) return `in ${days} days`
  return days === -1 ? '1 day overdue' : `${-days} days overdue`
}

export function formatMinutes(minutes: number): string {
  const whole = Math.max(0, Math.round(minutes))
  const hours = Math.floor(whole / 60)
  const rest = whole % 60
  if (hours === 0) return `${rest} min`
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`
}
