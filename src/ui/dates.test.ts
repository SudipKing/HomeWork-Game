import { expect, test } from 'vitest'
import { daysBetween, formatDate, formatMinutes, relativeDay, today } from './dates'

test('dates stay on the local calendar', () => {
  expect(today(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05')
  expect(formatDate('2026-01-05')).toBe('Mon, Jan 5')
  expect(formatDate('2026-02-31')).toBe('No date')
  expect(formatDate(null)).toBe('No date')
})

test('day counts ignore clock changes', () => {
  expect(daysBetween('2026-03-07', '2026-03-09')).toBe(2)
  expect(daysBetween('nope', '2026-03-09')).toBeNull()
})

test('relative wording', () => {
  expect(relativeDay('2026-01-05', '2026-01-05')).toBe('today')
  expect(relativeDay('2026-01-06', '2026-01-05')).toBe('tomorrow')
  expect(relativeDay('2026-01-08', '2026-01-05')).toBe('in 3 days')
  expect(relativeDay('2026-01-04', '2026-01-05')).toBe('1 day overdue')
  expect(relativeDay('2026-01-01', '2026-01-05')).toBe('4 days overdue')
})

test('minutes read as time', () => {
  expect([45, 60, 90].map(formatMinutes)).toEqual(['45 min', '1 h', '1 h 30 min'])
})
