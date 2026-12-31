import type { Question } from '../contract/course'
import type { Place } from '../contract/world'
import { advice } from './advice'
import { findRoomPlace } from './agenda'
import { createBattle, missedQuestions, scoreBattle, weeksToStudy, type Battle, type BattleScore } from './battle'
import { coinsText } from './celebrate'
import { formatDate, relativeDay, today } from './dates'
import { h, plural, type Child } from './dom'
import { dateInput, field } from './fields'
import { icon } from './icons'
import { createMonster } from './monster'
import { createSpring, reducedMotion, replay } from './motion'
import type { Shell } from './shell'
import { createWorkLog } from './work-log'

/** Unfinished attempts, so stepping back from a fight and returning does not lose it. */
const unfinished = new WeakMap<Shell, Map<string, Battle>>()

const newSeed = (): number => Math.floor(Math.random() * 2 ** 31)

export function openBossFight(shell: Shell, bossId: string, startNow = false): void {
  const { store, dialogs, actions, engine, celebrations } = shell
  const found = store.findBoss(bossId)
  if (!found) return
  const { course, boss } = found
  const saved = unfinished.get(shell) ?? new Map<string, Battle>()
  unfinished.set(shell, saved)

  const dialog = dialogs.open({ title: boss.name, className: 'boss-fight', onClosed: () => { settle(); stop() } })
  const monster = createMonster(boss.exam.kind)
  const health = h('div', { class: 'health-bar' }, h('i', { class: 'health-lag' }), h('i', { class: 'health-fill' }))
  const meter = h('div', { class: 'health', role: 'meter', 'aria-label': `${boss.name} health`, 'aria-valuemin': 0 }, health)
  const hearts = h('div', { class: 'hearts', role: 'img' })
  const jolt = createSpring(0, (value) => { meter.style.transform = `translateX(${value.toFixed(2)}px) rotate(${(value / 9).toFixed(2)}deg)` }, 620, 11)
  const stage = h('div', { class: 'fight-stage' })
  const why = h('p', { class: 'note' })
  const work = createWorkLog(shell, bossId)
  const describe = (): void => {
    const item = store.planItems().find((candidate) => candidate.id === bossId)
    const plan = shell.planner.plan.items.get(bossId)
    why.replaceChildren(icon('clock'), h('span', {}, item && plan ? `Study time: ${advice(item, plan, shell.planner.plan.today)}` : 'Study time'))
    work.refresh()
  }
  const stop = shell.planner.subscribe(describe)
  describe()
  dialog.panel.querySelector('.dialog-head')!.after(
    h('div', { class: 'fight-top' }, h('div', { class: 'monster-frame' }, monster.element), h('div', { class: 'fight-bars' }, meter, hearts)),
  )
  dialog.body.append(stage)

  const showStage = (name: string, ...content: Child[]): void => {
    stage.dataset.stage = name
    stage.replaceChildren(...content.filter((child): child is Node | string => Boolean(child)))
    dialog.body.scrollTop = 0
    if (!reducedMotion()) replay(stage, 'is-entering')
  }

  const showScore = (score: BattleScore | null): void => {
    dialog.panel.classList.toggle('has-score', score !== null)
    if (!score) return
    const left = score.needed - score.hits
    health.style.setProperty('--health', String(left / score.needed))
    health.style.setProperty('--hits', String(score.needed))
    meter.setAttribute('aria-valuemax', String(score.needed))
    meter.setAttribute('aria-valuenow', String(left))
    meter.setAttribute('aria-valuetext', `${plural(left, 'hit')} left`)
    const lives = score.hearts - score.misses
    hearts.setAttribute('aria-label', `You have ${plural(lives, 'heart')} left`)
    hearts.replaceChildren(
      ...Array.from({ length: score.hearts }, (_, index) => {
        const heart = icon('heart')
        heart.classList.add('heart')
        if (index >= lives) heart.classList.add('is-lost')
        if (index === lives) heart.classList.add('is-latest')
        return heart
      }),
    )
  }

  /** The monster only shows on its own floor, so the fight goes there before it starts. */
  const begin = (): void => {
    const floor = course.floors.find((candidate) => candidate.kind === 'exam' && candidate.boss.id === bossId)
    const place: Place | null = floor ? { kind: 'floor', courseId: course.id, floorId: floor.id } : null
    if (place && shell.hasWorld() && !shell.isAt(place)) return shell.travel(place, () => openBossFight(shell, bossId, true))
    const resumed = saved.get(bossId)
    if (resumed) ask(resumed)
    else void load()
  }

  const intro = (): void => {
    showScore(null)
    const open = course.floors
      .flatMap((floor) => (floor.kind === 'weeks' ? floor.rooms : []))
      .filter((room) => boss.weeks.includes(room.week))
      .flatMap((room) => room.tasks)
      .filter((task) => !store.isDone(task.id)).length
    const beaten = store.isBeaten(bossId)
    const examLine = (): string => {
      const { date } = boss.exam
      return `${course.code}, ${boss.exam.title}${date ? `. ${formatDate(date)}, ${relativeDay(date, today())}` : ''}`
    }
    const exam = h('p', { class: 'fight-exam' }, examLine())
    const dateField = field('Exam date', dateInput(boss.exam.date, `${bossId}-date`, (next) => { store.setDate(bossId, next); exam.textContent = examLine() }), 'fight-date')
    const start = h('button', { class: 'btn btn-primary', type: 'button', on: { click: begin } }, saved.has(bossId) ? 'Continue the fight' : beaten ? 'Practise again' : 'Start the fight')
    showStage(
      'intro',
      exam,
      h('p', { class: 'fight-lead' }, beaten
        ? 'You already beat this one. Fight it again for practice, nothing is at stake.'
        : `It guards ${weekRange(boss.weeks)}. Answer 7 of its 10 questions to win ${coinsText(boss.coins)}. Losing costs nothing.`),
      h('div', { class: 'dialog-actions' }, start),
      course.materials.length < 2 && h('p', { class: 'fight-tip' }, 'With only a syllabus, it mostly asks about study skills. ', h('button', { class: 'text-btn', type: 'button', on: { click: () => shell.openAddMore(course.id) } }, 'Add notes or readings'), ' for real questions.'),
      !beaten && dateField,
      !beaten && why,
      !beaten && work.element,
      open > 0 && !beaten && h('p', { class: 'fight-open' }, `${plural(open, 'task')} still open in those weeks. You can fight anyway.`),
    )
  }

  const load = async (): Promise<void> => {
    showScore(null)
    monster.setMood('idle')
    showStage('loading', h('div', { class: 'loader', role: 'status' }, h('i'), h('i'), h('i'), h('span', {}, 'Picking 10 questions')))
    dialog.panel.focus({ preventScroll: true })
    let battle: Battle | null = null
    try {
      battle = createBattle(await engine.createQuestions(course, bossId, newSeed()))
    } catch (error) {
      console.error(error)
    }
    if (!dialog.isOpen) return
    if (!battle) return failed()
    saved.set(bossId, battle)
    ask(battle)
  }

  const failed = (): void => {
    const retry = h('button', { class: 'btn btn-primary', type: 'button', on: { click: () => void load() } }, 'Try again')
    showStage(
      'failed',
      h('p', { class: 'fight-lead', role: 'alert' }, 'The questions did not load. Your progress is safe.'),
      h('p', {}, 'If it keeps happening, this class may need more reading material to ask about.'),
      h('div', { class: 'dialog-actions' }, retry, h('button', { class: 'btn btn-quiet', type: 'button', on: { click: dialog.close } }, 'Step back')),
    )
    retry.focus()
  }

  const ask = (battle: Battle): void => {
    const index = battle.answers.length
    const question = battle.questions[index]
    showScore(scoreBattle(battle))
    const prompt = h('h3', { class: 'question', tabindex: -1 }, question.prompt)
    const reply = h('div', { class: 'reply', role: 'status' })
    const choices = question.choices.map((choice, choiceIndex) =>
      h('button', { class: 'choice', type: 'button', on: { click: () => answer(battle, question, choiceIndex, choices, reply) } },
        h('kbd', { 'aria-hidden': 'true' }, String(choiceIndex + 1)), h('span', {}, choice)))
    showStage(
      'question',
      h('p', { class: 'question-count' }, `Question ${index + 1} of ${battle.questions.length}`),
      prompt,
      h('div', { class: question.choices.some((choice) => choice.length > 60) ? 'choices is-long' : 'choices' }, ...choices),
      reply,
    )
    prompt.focus({ preventScroll: true })
  }

  const answer = (battle: Battle, question: Question, given: number, choices: HTMLButtonElement[], reply: HTMLElement): void => {
    if (choices[0].disabled) return
    battle.answers.push(given)
    const right = given === question.answer
    const score = scoreBattle(battle)
    choices.forEach((choice, index) => {
      choice.disabled = true
      if (index === question.answer) mark(choice, 'is-right', 'check', index === given ? 'Your answer, correct' : 'Correct answer')
      else if (index === given) mark(choice, 'is-wrong', 'close', 'Your answer, wrong')
    })
    showScore(score)
    if (right) {
      jolt.kick(score.status === 'won' ? 900 : 560)
      monster.setMood(score.status === 'won' ? 'beaten' : 'hurt')
    } else {
      monster.setMood(score.status === 'lost' ? 'smug' : 'attack')
      replay(dialog.panel, 'is-struck')
    }
    actions.playBoss(bossId, right ? 'hit' : 'attack')

    const next = h('button', { class: 'btn btn-primary', type: 'button', on: { click: () => {
      if (score.status === 'fighting') {
        monster.setMood('idle')
        ask(battle)
      } else end(battle, score)
    } } }, score.status === 'fighting' ? 'Next question' : score.status === 'won' ? 'It falls' : 'See what to study')
    reply.className = `reply ${right ? 'is-right' : 'is-wrong'}`
    reply.replaceChildren(
      h('div', { class: 'reply-text' }, h('strong', {}, right ? 'Direct hit.' : `It hits back. The answer is "${question.choices[question.answer]}".`),
        question.explanation && h('p', {}, question.explanation)),
      next,
    )
    next.focus({ preventScroll: true })
    reply.scrollIntoView({ block: 'nearest', behavior: reducedMotion() ? 'auto' : 'smooth' })
  }

  const end = (battle: Battle, score: BattleScore): void => {
    saved.delete(bossId)
    if (score.status === 'won') won(battle, score)
    else lost(battle, score)
  }

  const won = (battle: Battle, score: BattleScore): void => {
    actions.playBoss(bossId, 'defeated')
    const before = store.coins
    store.defeatBoss(bossId)
    const earned = store.coins - before
    const done = h('button', { class: 'btn btn-primary', type: 'button', on: { click: dialog.close } }, 'Walk on')
    showStage(
      'won',
      h('h3', { class: 'fight-result' }, earned > 0 ? 'Monster beaten' : 'Beaten again'),
      h('p', { class: 'fight-lead' }, `${score.hits} right, ${score.misses} wrong. ${earned > 0 ? `You earned ${coinsText(earned)}.` : 'Good practice.'}`),
      h('div', { class: 'dialog-actions' }, done, h('button', { class: 'btn btn-quiet', type: 'button', on: { click: () => void load() } }, 'Practise again')),
      missedList(battle, 'Worth another look'),
    )
    celebrations.confetti(50)
    celebrations.coinBurst(monster.element, earned)
    done.focus({ preventScroll: true })
  }

  const lost = (battle: Battle, score: BattleScore): void => {
    actions.playBoss(bossId, 'victorious')
    const rematch = h('button', { class: 'btn btn-primary', type: 'button', on: { click: () => void load() } }, 'Rematch')
    const weeks = weeksToStudy(battle, boss.weeks)
    showStage(
      'lost',
      h('h3', { class: 'fight-result' }, 'Not this time'),
      h('p', { class: 'fight-lead' }, `${score.hits} right, ${score.misses} wrong. You kept all your coins. Study these weeks, then come back.`),
      h('ul', { class: 'study-weeks', 'aria-label': 'Weeks to study' }, ...weeks.map((week) => studyWeek(week))),
      h('div', { class: 'dialog-actions' }, rematch, h('button', { class: 'btn btn-quiet', type: 'button', on: { click: dialog.close } }, 'Step back')),
      missedList(battle, 'What you missed'),
    )
    rematch.focus({ preventScroll: true })
  }

  /** Closing on the last answer still counts, without needing the click through to the result. */
  const settle = (): void => {
    const battle = saved.get(bossId)
    const status = battle && scoreBattle(battle).status
    if (!status || status === 'fighting') return
    saved.delete(bossId)
    actions.playBoss(bossId, status === 'won' ? 'defeated' : 'victorious')
    if (status === 'won') store.defeatBoss(bossId)
  }

  const studyWeek = (week: number): HTMLElement => {
    const room = course.floors.flatMap((floor) => (floor.kind === 'weeks' ? floor.rooms : [])).find((candidate) => candidate.week === week)
    const label = [h('strong', {}, `Week ${week}`), room?.topic ? h('span', {}, room.topic) : null]
    const place = findRoomPlace(course, week)
    if (!place || !shell.hasWorld()) return h('li', {}, h('span', { class: 'study-link' }, ...label))
    return h('li', {}, h('button', { class: 'study-link', type: 'button', on: { click: () => shell.travel(place) } }, ...label, icon('walk')))
  }

  dialog.panel.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey || !/^[1-9]$/.test(event.key)) return
    stage.querySelectorAll<HTMLButtonElement>('.choice')[Number(event.key) - 1]?.click()
  })

  if (startNow) begin()
  else intro()
}

function mark(choice: HTMLElement, className: string, iconName: 'check' | 'close', label: string): void {
  choice.classList.add(className)
  choice.append(icon(iconName), h('span', { class: 'sr-only' }, label))
}

function missedList(battle: Battle, title: string): HTMLElement | null {
  const missed = missedQuestions(battle)
  if (missed.length === 0) return null
  return h(
    'details',
    { class: 'missed', open: true },
    h('summary', {}, title),
    h('ol', {}, ...missed.map(({ question, given }) =>
      h('li', {},
        h('p', { class: 'missed-prompt' }, question.prompt),
        h('p', { class: 'missed-answer' }, icon('check'), h('span', {}, question.choices[question.answer])),
        h('p', { class: 'missed-given' }, `You said: ${question.choices[given]}`),
        question.explanation && h('p', { class: 'missed-why' }, question.explanation)))),
  )
}

function weekRange(weeks: number[]): string {
  if (weeks.length === 0) return 'the whole class'
  const first = Math.min(...weeks)
  const last = Math.max(...weeks)
  return first === last ? `week ${first}` : `weeks ${first} to ${last}`
}
