import { expect, type Page, test } from '@playwright/test'
import { extremeCourses } from './courses'
import { skipDrawing, watchErrors } from './page'

const PREVIEW = 'http://localhost:5181/src/world/preview.html?manual&quality=low'
test.use({ viewport: { width: 480, height: 320 } })

let errors: string[]
test.beforeEach(({ page }) => { errors = watchErrors(page) })
test.afterEach(() => expect(errors).toEqual([]))

async function open(page: Page, built: number, draws = false): Promise<void> {
  if (!draws) await skipDrawing(page)
  await page.goto(`${PREVIEW}&built=${built}`)
  await page.waitForFunction(() => 'preview' in window)
}

/** Builds the extreme village and lets the building scenes play out. */
async function openExtreme(page: Page): Promise<void> {
  await open(page, 0)
  await page.evaluate((courses) => {
    const { preview } = window as any
    for (const course of courses) preview.store.addCourse(course)
    preview.step(12)
  }, extremeCourses())
}

const reach = (page: Page) => page.evaluate(async () => (await import(/* @vite-ignore */ '/checks/in-page/reach.ts' as string)).checkReach())

test('everything can be reached and used in ordinary classes', async ({ page }) => {
  await open(page, 4)
  const { places, problems } = await reach(page)
  expect(problems).toEqual([])
  expect(places).toBeGreaterThan(40)
})

test('everything can be reached and used in extreme classes', async ({ page }) => {
  await openExtreme(page)
  const { places, problems } = await reach(page)
  expect(problems).toEqual([])
  expect(places).toBeGreaterThan(40)
})

for (const [seed, built] of [[1, 4], [22, 3], [333, 1]])
  test(`random play never gets stuck, starting with ${built} built`, async ({ page }) => {
    await open(page, built)
    const report = await page.evaluate(async (number) => (await import(/* @vite-ignore */ '/checks/in-page/random-play.ts' as string)).randomPlay(number, 600), seed)
    expect(report.problems).toEqual({})
    expect(report.places).toBeGreaterThan(5)
    expect(report.walksAtTheEnd).toBe(true)
  })

test('going in and out does not use more and more memory', async ({ page }) => {
  await open(page, 2)
  const counts = await page.evaluate(async () => (await import(/* @vite-ignore */ '/checks/in-page/reach.ts' as string)).countAfterTrips(6))
  expect(counts.at(-1)).toEqual(counts[1])
})

test('every kind of place is drawn, by day and by night, and after the graphics restart', async ({ page }) => {
  await open(page, 1, true)
  const colors = await page.evaluate(async () => {
    const { begin, go, placesOf } = await import(/* @vite-ignore */ '/checks/in-page/world.ts' as string)
    const { colorsOnScreen } = await import(/* @vite-ignore */ '/checks/in-page/reach.ts' as string)
    const { world, store, step } = begin()
    const [course] = store.courses
    const all = placesOf(course)
    const arena = course.floors.find((floor: { kind: string }) => floor.kind === 'exam')
    const found: Record<string, number> = {}
    for (const theme of ['dark', 'light']) {
      world.setTheme(theme)
      for (const place of [{ kind: 'outside' }, all[0], all[1], { kind: 'floor', courseId: course.id, floorId: arena.id }]) {
        await go(place)
        world.tick(0.2)
        step(0.1)
        found[`${theme} ${JSON.stringify(place)}`] = colorsOnScreen()
      }
    }
    const loss = world.view.renderer.getContext().getExtension('WEBGL_lose_context')
    const canvas = world.view.renderer.domElement
    const back = new Promise((resolve) => canvas.addEventListener('webglcontextrestored', resolve, { once: true }))
    loss.loseContext()
    setTimeout(() => loss.restoreContext(), 300)
    await back
    step(0.5)
    found['after a restart'] = colorsOnScreen()
    return found
  })
  expect(Object.keys(colors)).toHaveLength(9)
  for (const [place, count] of Object.entries(colors)) expect(count, place).toBeGreaterThan(40)
})

test('a full village leaves plenty of time to draw each frame', async ({ page }) => {
  await openExtreme(page)
  const time = await page.evaluate(async () => (await import(/* @vite-ignore */ '/checks/in-page/reach.ts' as string)).thinkingTime())
  // Usually well under 1 ms. A frame has 16, so this only fails when something has become many times slower.
  expect(time).toBeLessThan(5)
})
