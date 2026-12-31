import { expect, test } from 'vitest'
import type { Course, Material } from '../contract/course'
import { classUsing, isCopy } from './copies'

const file = (text: string, fileName = 'syllabus.txt'): Material => ({ id: fileName, fileName, text })
const course = (code: string, ...materials: Material[]): Course => ({ id: code, plot: 0, code, title: '', floors: [], materials })

test('a renamed copy with other line breaks is still a copy', () => {
  expect(isCopy(file('TCSS 342\nHomework 1 due 1/8'), file('TCSS 342\n\n Homework 1  due 1/8 ', 'copy (1).txt'))).toBe(true)
})

test('a different date makes a different document', () => {
  expect(isCopy(file('Homework 1 due 1/8'), file('Homework 1 due 1/18'))).toBe(false)
  expect(isCopy(file('Homework due 1/8'), file('Homework due 18'))).toBe(false)
})

test('finds the class that uses a document, among all of its files', () => {
  const courses = [course('CSS 342', file('a')), course('MATH 126', file('b'), file('c'))]
  expect(classUsing(courses, file('c', 'renamed.txt'))?.code).toBe('MATH 126')
  expect(classUsing(courses, file('d'))).toBeUndefined()
  expect(classUsing([], file('a'))).toBeUndefined()
})
