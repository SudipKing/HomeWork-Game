import { describe, expect, it } from 'vitest'
import { isCurrentWeek, isOverdue, minutesLabel, wrapText } from './text'

const measure = (text: string) => text.length

describe('wrapText', () => {
  it('wraps on words', () => expect(wrapText('read chapter four', 9, 3, measure)).toEqual(['read', 'chapter', 'four']))
  it('ends with an ellipsis when out of lines', () => {
    const lines = wrapText('one two three four five six', 9, 2, measure)
    expect(lines).toHaveLength(2)
    expect(lines[1]!.endsWith('…')).toBe(true)
    expect(lines[1]!.length).toBeLessThanOrEqual(9)
  })
  it('splits a word longer than a line', () => expect(wrapText('abcdefghij', 4, 5, measure).join('')).toBe('abcdefghij'))
  it('survives empty text and absurd widths', () => {
    expect(wrapText('  ', 9, 2, measure)).toEqual([])
    expect(wrapText('abc', 0, 2, measure)).toHaveLength(2)
  })
})

describe('dates', () => {
  it('is overdue only after the due day', () => {
    expect(isOverdue('2026-03-05', '2026-03-05')).toBe(false)
    expect(isOverdue('2026-03-05', '2026-03-06')).toBe(true)
    expect(isOverdue(null)).toBe(false)
  })
  it('knows the current week', () => {
    expect(isCurrentWeek('2026-03-02', new Date(2026, 2, 8, 23))).toBe(true)
    expect(isCurrentWeek('2026-03-02', new Date(2026, 2, 9))).toBe(false)
  })
  it('formats minutes', () => expect([45, 60, 95].map(minutesLabel)).toEqual(['45 min', '1 h', '1 h 35 min']))
})
