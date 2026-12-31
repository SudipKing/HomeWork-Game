import { expect, type Locator, type Page, test } from '@playwright/test'
import { writeBackup } from '../src/state/backup'
import { Store } from '../src/state/store'
import { extremeCourses } from './courses'
import { skipDrawing, watchErrors } from './page'

const GAME = 'http://localhost:5182/'
const SYLLABUS = 'checks/files/syllabus.txt'

let errors: string[]
test.beforeEach(async ({ page }) => {
  errors = watchErrors(page)
  await skipDrawing(page)
})
test.afterEach(() => expect(errors).toEqual([]))

/** The panel in front. */
const panel = (page: Page): Locator => page.locator('.dialog-layer:not(.is-leaving):not([inert]) .panel').last()
const button = (within: Page | Locator, name: string | RegExp): Locator => within.getByRole('button', { name }).first()

async function closePanels(page: Page): Promise<void> {
  await expect(async () => {
    if (await panel(page).count()) await page.keyboard.press('Escape')
    expect(await panel(page).count()).toBe(0)
  }).toPass()
}

/** Opens a task or exam from the quest log. */
async function openItem(page: Page, title: string | RegExp): Promise<void> {
  await closePanels(page)
  await button(page, "Open today's plan").click()
  await panel(page).getByRole('tab', { name: 'Quest log' }).click()
  await panel(page).locator('.log-open').filter({ hasText: title }).first().click()
}

/** The first ruin is ahead and to the left. Walking that way gets there at any frame rate. */
async function walkToRuin(page: Page, steer: (x: number, y: number) => Promise<void>): Promise<void> {
  await steer(-0.7, 0.7)
  await expect(page.locator('.prompt')).toContainText('Build a class here', { timeout: 40_000 })
  await steer(0, 0)
}

async function buildFromSyllabus(page: Page): Promise<void> {
  await panel(page).locator('input[type=file]').setInputFiles(SYLLABUS)
  await button(page, 'Find my deadlines').click()
  await expect(panel(page).locator('.review-item')).toHaveCount(4)
  await button(page, 'Build the house').click()
  await expect(page.locator('.prompt')).toContainText('Enter ENGR 215', { timeout: 60_000 })
}

/** Panels spring open, so this waits for them to settle before calling anything too wide. */
async function expectToFit(page: Page): Promise<void> {
  await expect.poll(() => page.evaluate(() => {
    const layers = document.querySelectorAll('.dialog-layer:not(.is-leaving):not([inert]) .panel')
    const root = layers[layers.length - 1] ?? document.querySelector('#ui')!
    return [...root.querySelectorAll('*')].filter((element) => {
      const box = element.getBoundingClientRect()
      return box.width > 1 && (box.right > innerWidth + 2 || box.left < -2) && !element.closest('.sr-only, .chips')
    }).map((element) => `${element.tagName}.${element.getAttribute('class')}`)
  })).toEqual([])
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
}

test('a whole class can be played from syllabus to gold with a keyboard', async ({ page }) => {
  // Animations take ages without a graphics card, and this also covers people who turn them off. The phone checks keep them on.
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 800, height: 600 })
  await page.goto(GAME)
  await button(page, 'Begin the walk').click()
  await walkToRuin(page, async (x, y) => {
    for (const [key, held] of [['w', y > 0], ['a', x < 0]] as const) await (held ? page.keyboard.down(key) : page.keyboard.up(key))
  })
  await page.keyboard.press('e')
  await buildFromSyllabus(page)

  for (const title of ['Homework 1', 'Homework 2']) {
    await openItem(page, title)
    await button(panel(page), 'Mark as done').click()
    await expect(panel(page).locator('.task-outcome')).toContainText('You earned 55 coins')
  }

  await openItem(page, 'Midterm')
  await button(panel(page), 'Start the fight').click()
  await expect(panel(page).locator('.question')).toBeVisible({ timeout: 60_000 })
  await winFight(page)
  await closePanels(page)

  // Everything has to survive closing the game, once the save has reached the disk.
  await expect.poll(() => countOnDisk(page, 'beaten')).toBe(1)
  await page.reload()
  await button(page, 'Keep walking').click()
  await expect(page.locator('.coin-count')).toHaveText('260')
  await openItem(page, 'Homework 3')
  await button(panel(page), 'Mark as done').click()
  await expect(panel(page).locator('.task-outcome')).toContainText('That finished ENGR 215')
})

function countOnDisk(page: Page, list: 'beaten' | 'courses'): Promise<number> {
  return page.evaluate((name) => new Promise<number>((resolve, reject) => {
    const open = indexedDB.open('student-helper', 1)
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const read = open.result.transaction('saves').objectStore('saves').get('current')
      read.onerror = () => reject(read.error)
      read.onsuccess = () => {
        open.result.close()
        resolve(read.result?.snapshot[name].length ?? 0)
      }
    }
  }), list)
}

/** Learns the right answers from each loss, like a student would. */
async function winFight(page: Page): Promise<void> {
  const known = new Map<string, string>()
  for (let round = 0; round < 25; round++) {
    while (await panel(page).locator('.choice').count()) {
      const question = (await panel(page).locator('.question').textContent())!
      const answer = known.get(question)
      const texts = await panel(page).locator('.choice > span').allTextContents()
      await page.keyboard.press(String(Math.max(0, texts.indexOf(answer ?? '')) + 1))
      known.set(question, (await panel(page).locator('.choice.is-right > span').first().textContent())!)
      await expect(panel(page).locator('.reply .btn')).toBeFocused()
      await page.keyboard.press('Enter')
    }
    const result = await panel(page).locator('.fight-result').textContent()
    if (result === 'Monster beaten') return
    await button(panel(page), 'Rematch').click()
    await expect(panel(page).locator('.question')).toBeVisible()
  }
  throw new Error('The monster was never beaten')
}

async function without3D(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext as (...given: unknown[]) => unknown
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
      return kind.startsWith('webgl') ? null : original.call(this, kind, ...rest)
    } as typeof HTMLCanvasElement.prototype.getContext
  })
  await page.setViewportSize({ width: 700, height: 700 })
  await page.goto(GAME)
}

const ignoreMissing3D = (): void => {
  errors.splice(0, errors.length, ...errors.filter((error) => !/webgl/i.test(error)))
}

test('the same syllabus cannot build two houses', async ({ page }) => {
  await without3D(page)
  const text = 'ENGR 215 Signals\nQuarter begins January 4, 2027\nHomework 1 due January 8.\nHomework 2 due January 15.\nMidterm exam January 20.'
  const upload = (...files: [name: string, text: string][]) => giveFiles(panel(page).locator('input[type=file]'), files)

  // Twice in one go counts once.
  await button(page, 'Add a class').click()
  await upload(['syllabus.txt', text], ['syllabus (1).txt', text])
  await expect(panel(page).locator('.file.is-failed')).toContainText('Same as syllabus.txt')
  await button(panel(page), 'Find my deadlines').click()
  await button(panel(page), 'Build the house').click()
  await expect(page.locator('.camp-classes li')).toHaveCount(1)
  await closePanels(page)

  // A renamed copy is turned away, also after closing the game.
  await expect.poll(() => countOnDisk(page, 'courses')).toBe(1)
  await page.reload()
  await button(page, 'Add a class').click()
  await upload(['renamed.txt', text])
  await expect(panel(page)).toContainText('Already used for ENGR 215')
  await expect(panel(page)).toContainText('You already have a house for this')
  await expect(button(panel(page), 'Find my deadlines')).toBeDisabled()

  // Another class still builds, without the copy.
  await upload(['other.txt', text.replace('ENGR 215', 'MATH 126')])
  await button(panel(page), 'Find my deadlines').click()
  await button(panel(page), 'Build the house').click()
  await expect(page.locator('.camp-classes li')).toHaveCount(2)
  await closePanels(page)

  // Adding it to a finished house is turned away as well.
  await button(page, 'Open the plan').click()
  await button(panel(page), 'Add homework or files').click()
  await upload(['again.txt', text])
  await expect(panel(page)).toContainText('again.txt is already in ENGR 215')
  await expectToFit(page)
  ignoreMissing3D()
})

test('the plan still works when 3D cannot start', async ({ page }) => {
  await without3D(page)
  await restoreVillage(page)
  await expect(page.locator('.base-camp')).toContainText('The 3D world could not start')
  await expect(page.locator('.camp-classes li')).toHaveCount(6)
  await expectToFit(page)
  await button(page, 'Open the plan').click()
  await expect(panel(page)).toContainText('today')
  ignoreMissing3D()
})

/** Hands over files that are not on the disk. */
async function giveFiles(input: Locator, files: [name: string, text: string][]): Promise<void> {
  await input.evaluate((element: HTMLInputElement, given) => {
    const all = new DataTransfer()
    for (const [name, text] of given) all.items.add(new File([text], name))
    element.files = all.files
    element.dispatchEvent(new Event('change'))
  }, files)
}

async function restoreVillage(page: Page): Promise<void> {
  const store = new Store()
  for (const course of extremeCourses()) store.addCourse(course)
  await giveFiles(page.locator('.start-over input[type=file]'), [['backup.json', writeBackup(store.snapshot())]])
}

for (const [name, viewport] of [['upright', { width: 375, height: 667 }], ['sideways', { width: 740, height: 360 }]] as const)
  test.describe(`on a phone held ${name}`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true, deviceScaleFactor: 1 })

    test('the joystick walks to a ruin and a class can be built by touch', async ({ page }) => {
      await page.goto(GAME)
      await expectToFit(page)
      await button(page, 'Begin the walk').tap()
      const stick = page.locator('.stick')
      await expect(stick).toBeVisible()
      const box = (await stick.boundingBox())!
      const touch = await page.context().newCDPSession(page)
      const at = (x: number, y: number) => [{ x: box.x + box.width / 2 + x * 45, y: box.y + box.height / 2 - y * 45 }]
      await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(0, 0) })
      await walkToRuin(page, async (x, y) => {
        if (x || y) await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(x, y) })
        else await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      })
      await expect(stick).not.toHaveClass(/is-held/)
      await page.locator('.prompt').tap()
      await expectToFit(page)
      await buildFromSyllabus(page)
      await expectToFit(page)
    })

    test('every panel fits, even with extreme classes', async ({ page }) => {
      await page.goto(GAME)
      await restoreVillage(page)
      await button(page, 'Keep walking').tap()
      await expectToFit(page)

      await button(page, "Open today's plan").tap()
      await expect(panel(page)).toContainText('will not fit')
      await expectToFit(page)
      await panel(page).getByRole('tab', { name: 'Quest log' }).tap()
      await expectToFit(page)
      await button(panel(page), 'Add homework or files').tap()
      await expect(panel(page)).toContainText('Or type one in')
      await expectToFit(page)

      await openItem(page, 'A very long title')
      await button(panel(page), 'Edit').tap()
      await expectToFit(page)
      await button(panel(page), 'Mark as done').tap()
      await expect(panel(page).locator('.task-outcome')).toContainText('You earned')

      await openItem(page, 'Exam 1')
      await expect(button(panel(page), 'Start the fight')).toBeVisible()
      await expectToFit(page)
      await button(panel(page), 'Start the fight').tap()
      await expect(panel(page).locator('.question')).toBeVisible({ timeout: 60_000 })
      await expectToFit(page)
    })
  })
