import { expect, test } from 'vitest'
import { ACCURACY_CASES } from '../testing/accuracy-fixtures'
import { HOLDOUT_CASES } from '../testing/holdout-fixtures'
import { scoreDraft } from '../testing/score'
import { draftCourse } from './draft-course'

test.each([...ACCURACY_CASES, ...HOLDOUT_CASES].map((each) => [each.code, each] as const))('%s matches the answers written by hand', (_, each) => {
  const { problems, right, total } = scoreDraft(each, draftCourse([each.material], '2026-12-29'))
  expect(problems).toEqual([])
  expect(right).toBe(total)
})
