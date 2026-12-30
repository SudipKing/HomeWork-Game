interface Step {
  delay: number
  elapsed: number
  duration: number
  update: (t: number) => void
  finish: () => void
}

/** Tweens driven by the render loop, so they pause with the tab. */
export class Timeline {
  private steps: Step[] = []

  run(duration: number, update: (t: number) => void, delay = 0): Promise<void> {
    return new Promise((finish) => {
      this.steps.push({ delay, elapsed: 0, duration, update, finish })
    })
  }

  after(delay: number, action: () => void): void {
    void this.run(0, action, delay)
  }

  update(dt: number): void {
    const finished: Step[] = []
    for (const step of [...this.steps]) {
      step.elapsed += dt
      const time = step.elapsed - step.delay
      if (time < 0) continue
      step.update(step.duration === 0 ? 1 : Math.min(1, time / step.duration))
      if (time >= step.duration) finished.push(step)
    }
    if (finished.length === 0) return
    this.steps = this.steps.filter((step) => !finished.includes(step))
    for (const step of finished) step.finish()
  }

  /** Jumps every tween to its end so no caller waits forever. */
  flush(): void {
    const steps = this.steps
    this.steps = []
    for (const step of steps) {
      step.update(1)
      step.finish()
    }
  }
}
