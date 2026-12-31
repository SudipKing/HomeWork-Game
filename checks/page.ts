import type { Page } from '@playwright/test'

/** Collects everything that goes wrong in the page, for the check to compare with an empty list. */
export function watchErrors(page: Page): string[] {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(String(error.stack)))
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()) })
  return errors
}

/**
 * Leaves out only the last step, putting pixels on the screen, which takes seconds per frame without a graphics card.
 * Walking, solid things, panels and building every scene all still run for real.
 */
export async function skipDrawing(page: Page): Promise<void> {
  await page.addInitScript(() => {
    for (const name of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced', 'drawRangeElements'] as const)
      WebGL2RenderingContext.prototype[name] = () => {}
  })
}
