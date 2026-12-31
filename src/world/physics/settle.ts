const PASSES = 8

/**
 * Getting out of one thing can push into the next, as in a corner, so `push` runs until nothing moves.
 * `push` returns true while it still had to move something. The answer is false when there is no room to stand.
 */
export function settle(push: () => boolean): boolean {
  for (let pass = 0; pass < PASSES; pass++) if (!push()) return true
  return false
}
