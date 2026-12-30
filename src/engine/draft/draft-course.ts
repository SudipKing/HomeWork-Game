import type { CourseDraft, DraftExam, DraftTask, IsoDate, Material } from '../../contract/course'
import { Calendar, createCalendar, findAnchor, findStatedEnd, findStatedStart } from './calendar'
import { findCourseName } from './course-name'
import { addDays, daysBetween, findDates, findRawDates, prettyDate, schoolMonday } from './dates'
import { estimateMinutes, estimateReadingLength } from './estimates'
import { findExam, type ExamMention } from './exams'
import { capitalise, joinDueLines, listWords, shorten, toLines } from './lines'
import { describeMaterial, findRole, plainName, weekInName, type MaterialRole } from './material-role'
import { byWeekThenDate, mergeExams, mergeTasks } from './merge'
import { ADMIN_TEXT, readSchedule, type Fragment, type Schedule } from './schedule'
import { findRecurring, type Recurring } from './recurring'
import { findTasks, type TaskMention } from './tasks'
import { findUndated } from './undated'

const MAX_WEEKS = 30
const WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']
const NO_CLASS = /\b(?:no (?:class|lecture|school)|holiday|(?:spring|fall|winter|thanksgiving|reading|mid-?term) (?:break|recess|week)|campus closed|thanksgiving)\b/i
const FINALS_WEEK = /^finals?(?: exam)? ?(?:week|period)?s?$/i

interface Source {
  material: Material
  lines: string[]
  role: MaterialRole
}

interface Reading {
  tasks: TaskMention[]
  exams: ExamMention[]
  topics: Map<number, string[]>
  breaks: Map<number, string>
}

/** The calendar behind the draft, reused when the house is built so breaks keep the right room dates. */
export function readCalendar(materials: Material[], today: IsoDate): Calendar {
  const sources = readSources(materials)
  const { anchor, schedules } = readSchedules(sources, today)
  return calendarFrom(sources, schedules, anchor)
}

export function draftCourse(materials: Material[], today: IsoDate): CourseDraft {
  const warnings: string[] = []
  const sources = readSources(materials)
  const { anchor, schedules } = readSchedules(sources, today)
  const statedCalendar = calendarFrom(sources, schedules, anchor)
  const planLines = sources.filter((source) => source.role === 'schedule').flatMap((source) => source.lines)
  const statedEnd = findStatedEnd(planLines, anchor)
  const reading = readFragments(schedules, statedCalendar, anchor, statedEnd)

  const name = findCourseName(materials, (material) => sources.find((source) => source.material === material)!.lines)
  if (!name.code && !name.title) warnings.push('I could not find a course code, so please type the class name yourself.')

  const sheets = sources.filter((source) => source.role !== 'schedule')
  const merged = mergeTasks([...reading.tasks, ...sheets.filter((source) => source.role === 'assignment').map((source) => sheetTask(source, anchor))])
  const exams = mergeExams(reading.exams)

  // A chapter that is already listed as reading does not need a suggestion too.
  const isListed = (task: TaskMention) => task.series === 'chapter' && merged.some((other) => other.kind === 'reading' && other.week === task.week)
  merged.splice(0, merged.length, ...merged.filter((task) => !isListed(task)))
  const calendar = statedCalendar.startDate ? statedCalendar : guessCalendar(merged, exams, warnings)
  if (!calendar.startDate) warnings.push('I could not find when the term starts. Add the start date to see dates on each room.')

  const weekCount = countWeeks(sources, schedules, merged, exams, calendar, statedEnd, warnings)
  const termEnd = statedEnd ?? (calendar.startDate && calendar.startOf(weekCount + 1))
  const isOutside = (date: IsoDate) =>
    schedules.length > 0 && statedCalendar.startDate !== null && termEnd !== null && (daysBetween(statedCalendar.startDate, date) < -7 || daysBetween(termEnd, date) > 28)
  const clamp = (week: number) => Math.min(weekCount, Math.max(1, Math.round(week)))
  let nextId = 1
  const tasks: DraftTask[] = []

  const unplaced = merged.filter((task) => task.due === null && task.week === null)
  if (unplaced.length > 0) warnings.push(`I guessed the week for ${listTitles(unplaced)} because no date was given.`)
  for (const task of merged) {
    const due = task.due ?? weekdayDate(calendar, task.week, task.weekday)
    const position = unplaced.indexOf(task)
    const fallback = position === -1 ? 1 : Math.ceil(((position + 1) * weekCount) / unplaced.length)
    tasks.push({
      id: `task-${nextId++}`,
      title: task.title,
      kind: task.kind,
      week: clamp((due && !(task.week && isOutside(due)) ? calendar.weekOf(due) : null) ?? task.week ?? fallback),
      due,
      ...doubtOf(due && isOutside(due) ? `${prettyDate(due)} is outside the term.` : (task.doubt ?? (position === -1 ? null : 'No date or week was given, so this week is a guess.'))),
      minutes: estimateMinutes(task.kind, task.title, task.details),
      details: task.details,
    })
  }
  const conflicted = merged.filter((task) => task.hasTwoDates)
  if (conflicted.length > 0) warnings.push(`${capitalise(listTitles(conflicted))} appeared with more than one date. Please check the due date.`)

  const readings = sheets.filter((source) => source.role === 'reading')
  const guessed: Source[] = []
  readings.forEach((source, index) => {
    const listed = findListedReading(source, tasks)
    if (listed) {
      listed.details += `\n${fromFile(source.material)}`
      return
    }
    if (weekFor(source, reading.topics) === null) guessed.push(source)
    tasks.push({ ...readingTask(source, `task-${nextId++}`, clamp(weekFor(source, reading.topics) ?? index + 1)), ...doubtOf(guessed.includes(source) ? 'This file does not say which week it is for.' : null) })
  })
  if (guessed.length > 0) warnings.push(`I guessed which week ${listNames(guessed)} belongs to. Move it if that is wrong.`)

  const draftExams = placeExams(exams, calendar, weekCount, clamp, warnings)
  const weekTopics: Record<number, string> = {}
  for (let week = 1; week <= weekCount; week++) {
    const topics = reading.topics.get(week) ?? []
    const topic = topics.length > 0 ? shorten(topics.slice(0, 3).join('; '), 110) : reading.breaks.get(week)
    if (topic) weekTopics[week] = topic
    const isBreak = topics.length === 0 && reading.breaks.has(week)
    const isExamWeek = !topic && draftExams.some((exam) => exam.week === week)
    if (isBreak || isExamWeek || tasks.some((task) => task.week === week)) continue
    tasks.push({
      id: `task-${nextId++}`,
      title: topic ? shorten(`Suggested: ${/\breview$/i.test(topic) ? '' : /\breview\b/i.test(topic) ? 'go over ' : 'review '}${topic}`, 90) : `Suggested: review week ${week} notes`,
      kind: 'study',
      week,
      due: null,
      minutes: 45,
      details: 'This is a study suggestion from your planner. It is not in your course files.',
    })
  }

  const undated = findUndated(planLines, new Set(tasks.filter((task) => task.kind !== 'study').map((task) => task.kind)))
  if (schedules.length === 0) warnings.push('I did not find a syllabus or schedule, so this is a small starter plan built from your files.')
  else if (undated) warnings.push(undated)
  else if (merged.length === 0) warnings.push('I did not find any assignments with a week or date. Add the ones you know about.')
  if (schedules.length > 0 && draftExams.length === 0) warnings.push('I did not find any exams. Add one if your class has a midterm or final.')

  return {
    code: name.code ?? name.title ?? 'My Class',
    title: name.title ?? '',
    startDate: calendar.startDate,
    weekCount,
    weekTopics,
    tasks: tasks.sort(byWeekThenDate),
    exams: draftExams,
    warnings,
  }
}

function readSources(materials: Material[]): Source[] {
  return materials.map((material) => {
    const lines = joinDueLines(toLines(material.text), (text) => findRawDates(text).length > 0)
    return { material, lines, role: findRole(material, lines) }
  })
}

function readSchedules(sources: Source[], today: IsoDate): { anchor: IsoDate; schedules: Schedule[] } {
  const plans = sources.filter((source) => source.role === 'schedule')
  const anchor = findAnchor((plans.length > 0 ? plans : sources).flatMap((source) => source.lines), today)
  return { anchor, schedules: plans.map((source) => readSchedule(source.lines, anchor)) }
}

function calendarFrom(sources: Source[], schedules: Schedule[], anchor: IsoDate): Calendar {
  const weekStarts = new Map<number, IsoDate>()
  for (const schedule of schedules) for (const [week, date] of schedule.weekStarts) if (!weekStarts.has(week)) weekStarts.set(week, date)
  const stated = findStatedStart(sources.filter((source) => source.role === 'schedule').flatMap((source) => source.lines), anchor)
  if (stated || weekStarts.size > 0) return createCalendar(stated, weekStarts)
  const rowDates = schedules.flatMap((schedule) => schedule.rowDates).sort()
  const isClassList = schedules.some((schedule) => schedule.maxWeek === 0) && rowDates.length >= 5
  return new Calendar(isClassList ? rowDates[0] : null, weekStarts)
}

function guessCalendar(tasks: TaskMention[], exams: ExamMention[], warnings: string[]): Calendar {
  const day = (date: IsoDate) => (new Date(Date.parse(date)).getUTCDay() + 6) % 7
  const starts = tasks.flatMap((task) => (task.due && task.week ? [addDays(task.due, -day(task.due) - (task.week - 1) * 7)] : [])).sort()
  const middle = starts[Math.floor(starts.length / 2)]
  if (middle && starts.filter((start) => start === middle).length > starts.length / 2) {
    warnings.push('I worked out the start of the term from the due dates and week numbers. Please check it.')
    return new Calendar(middle, new Map())
  }
  const dates = [...new Set([...tasks.map((task) => task.due), ...exams.map((exam) => exam.date)])].filter((date) => date !== null).sort()
  if (dates.length < 3) return new Calendar(null, new Map())
  warnings.push('I guessed the start of the term from the earliest due date. Change it if classes started sooner.')
  return new Calendar(addDays(dates[0], -day(dates[0])), new Map())
}

function readFragments(schedules: Schedule[], calendar: Calendar, anchor: IsoDate, termEnd: IsoDate | null): Reading {
  const recurring: Recurring[] = []
  const closed = new Set<IsoDate>()
  const reading: Reading = { tasks: [], exams: [], topics: new Map(), breaks: new Map() }
  for (const { fragments, rowDates, maxWeek } of schedules)
    for (const fragment of fragments) {
      const placed = placeFragment(withoutClosures(fragment), calendar)
      if (NO_CLASS.test(placed.text)) for (const date of [...findDates(placed.text, anchor), ...(placed.isDay ? [placed.rowDate!] : [])]) closed.add(date.start)
      if (NO_CLASS.test(placed.text) && !/\bdue\b/i.test(placed.text)) {
        if (placed.week !== null && placed.section === 'schedule') reading.breaks.set(placed.week, shorten(placed.text, 80))
        continue
      }
      const rule = findRecurring(placed.text, anchor, calendar.startDate, termEnd)
      if (rule) {
        recurring.push(rule)
        continue
      }
      const plural = /\b(two|three)\s(?:in-class\s)?(?:mid-?terms|exams)\b/i.exec(placed.text)
      if (plural && findDates(placed.text, anchor).length === 0) {
        for (let number = 1; number <= (plural[1].toLowerCase() === 'two' ? 2 : 3); number++)
          reading.exams.push({ kind: 'midterm', number, title: `Midterm ${number}`, date: null, week: null, weekday: null, isPlaced: false, rest: '', doubt: null })
        continue
      }
      const exam = findExam(placed, anchor)
      if (exam) reading.exams.push(exam)
      const { tasks, leading } = findTasks(placed, exam ? exam.rest : placed.text, anchor)
      reading.tasks.push(...tasks)
      addTopic(reading, placed, exam ? '' : (leading ?? placed.text), rowDates.length >= 5 && maxWeek === 0)
    }
  // Items listed one by one are more reliable than the general rule about them.
  for (const { series, tasks } of recurring) {
    if (reading.tasks.some((task) => task.series === series && (task.due !== null || task.number !== null))) continue
    reading.tasks.push(...tasks.map((task) => (closed.has(task.due!) ? { ...task, doubt: 'There is no class that day, so this one may not happen.' } : task)))
  }
  return reading
}

/** Turns "Queues (no class Monday)" into "Queues". */
function withoutClosures(fragment: Fragment): Fragment {
  const text = fragment.text.replace(/\s?\([^()]{0,80}\)/g, (aside) => (NO_CLASS.test(aside) ? '' : aside)).trim()
  return text ? { ...fragment, text } : fragment
}

function placeFragment(fragment: Fragment, calendar: Calendar): Fragment {
  if (fragment.week !== null || !fragment.rowDate) return fragment
  return { ...fragment, week: calendar.weekOf(fragment.rowDate.start) }
}

function addTopic(reading: Reading, fragment: Fragment, text: string, isClassList: boolean): void {
  const isScheduled = fragment.section === 'schedule' || (isClassList && fragment.section === 'other' && fragment.isDay)
  if (fragment.week === null || !isScheduled || !['topic', 'any'].includes(fragment.column)) return
  const topic = text.replace(/^(?:topics?|lecture|theme|covers?|unit)\s?\d{0,2}\s?[:.-]\s?/i, '').replace(/[\s:;,.(-]+$/, '').trim()
  if (topic.length < 3 || topic.length > 110 || !/[a-z]{3}|^\d{4}$/i.test(topic) || ADMIN_TEXT.test(topic) || FINALS_WEEK.test(topic)) return
  if (topic.split(' ').length > 7 && /\b(?:is|are|was|were)\b/i.test(topic)) return
  if (/^(?:due|no\b|tba|none|optional)/i.test(topic)) return
  for (let week = fragment.week; week <= (fragment.weekEnd ?? fragment.week); week++) {
    const topics = reading.topics.get(week) ?? []
    if (!topics.some((known) => known.toLowerCase() === topic.toLowerCase())) topics.push(topic)
    reading.topics.set(week, topics)
  }
}

function countWeeks(
  sources: Source[],
  schedules: Schedule[],
  tasks: TaskMention[],
  exams: ExamMention[],
  calendar: Calendar,
  statedEnd: IsoDate | null,
  warnings: string[],
): number {
  const maxLabel = Math.max(0, ...schedules.map((schedule) => schedule.maxWeek))
  if (maxLabel > 1) return Math.min(MAX_WEEKS, maxLabel)
  const plan = sources.filter((source) => source.role === 'schedule').flatMap((source) => source.lines)
  const stated = plan.map((line) => /\b(\d{1,2})[\s-]weeks?\b(?! (?:of|before|after|late|in advance|notice|prior))/i.exec(line)).find((match) => match && Number(match[1]) >= 4)
  if (stated) return Math.min(MAX_WEEKS, Number(stated[1]))

  const fromEnd = statedEnd ? (calendar.weekOf(statedEnd) ?? 0) : 0
  if (schedules.length > 0 && fromEnd > 1) return Math.min(MAX_WEEKS, fromEnd)

  const finalDate = exams.find((exam) => exam.kind === 'final')?.date ?? null
  const dates = [...tasks.map((task) => task.due), ...exams.map((exam) => exam.date), ...schedules.flatMap((schedule) => schedule.rowDates)]
  const weekOf = (date: IsoDate | null) => (date ? (calendar.weekOf(date) ?? 0) : 0)
  // Finals usually fall in the week after classes end, so they do not add a room of their own.
  const fromDates = Math.max(0, weekOf(finalDate) - 1, ...dates.filter((date) => date !== finalDate).map(weekOf))
  const text = plan.slice(0, 200).join('\n')
  const fromTerm = /\bquarter\b/i.test(text) ? 10 : /\bsemester\b/i.test(text) ? 15 : 0
  if (schedules.length > 0) {
    const count = Math.max(fromDates, fromTerm, ...tasks.map((task) => task.week ?? 0))
    if (count > 1) warnings.push(`There were no numbered weeks, so I worked out about ${Math.min(MAX_WEEKS, count)} weeks from the dates and term.`)
    return Math.min(MAX_WEEKS, Math.max(1, count))
  }
  const named = sources.map((source) => weekInName(source.material, source.lines) ?? 0)
  return Math.min(MAX_WEEKS, Math.max(1, sources.length, fromDates, ...named))
}

function sheetTask(source: Source, anchor: IsoDate): TaskMention {
  const title = describeMaterial(source.material, source.lines, 'assignment')
  const top = source.lines.filter((line) => line.trim() !== '').slice(0, 25)
  const dueLine = top.find((line) => /\bdue\b/i.test(line) && findDates(line, anchor).length > 0)
  const fragment: Fragment = { text: title, column: 'work', week: weekInName(source.material, source.lines), weekEnd: null, rowDate: null, dueDate: null, isOrphan: false, isDay: false, section: 'other', isWeekTitle: false }
  const known = findTasks(fragment, title, anchor).tasks[0]
  const dueText = dueLine?.slice(dueLine.search(/\bdue\b/i)) ?? ''
  return {
    title,
    kind: known?.kind ?? 'homework',
    series: known?.series ?? '',
    number: known?.number ?? null,
    due: (findDates(dueText, anchor)[0] ?? (dueLine ? findDates(dueLine, anchor)[0] : undefined))?.start ?? null,
    week: fragment.week,
    weekday: null,
    doubt: null,
    details: `${fromFile(source.material)}\n${shorten(top.slice(0, 8).join(' '), 260)}`,
  }
}

function readingTask(source: Source, id: string, week: number): DraftTask {
  const name = describeMaterial(source.material, source.lines, 'reading')
  const isNotes = /\b(?:notes?|slides?|lecture|review|study guide|practice)\b/i.test(plainName(source.material))
  return {
    id,
    title: isNotes ? `Review ${name}` : `Read ${name}`,
    kind: isNotes ? 'study' : 'reading',
    week,
    due: null,
    minutes: estimateReadingLength(source.material.text),
    details: fromFile(source.material),
  }
}

/** Finds the syllabus entry for an uploaded chapter, so "Chapter 3" is not listed twice. */
function findListedReading(source: Source, tasks: DraftTask[]): DraftTask | undefined {
  const chapter = /\bch(?:apter|\.)?\s?0?(\d{1,2})\b/i
  const number = chapter.exec(describeMaterial(source.material, source.lines, 'reading'))?.[1]
  return number ? tasks.find((task) => task.kind === 'reading' && chapter.exec(task.title.replace(/chapters/i, 'chapter'))?.[1] === number) : undefined
}

/** Question writing looks for this line to learn which week a file ended up in. */
export function fromFile(material: Material): string {
  return `From your file "${material.fileName}".`
}

function weekFor(source: Source, topics: Map<number, string[]>): number | null {
  const named = weekInName(source.material, source.lines)
  if (named) return named
  const name = describeMaterial(source.material, source.lines, 'reading').toLowerCase()
  const words = name.split(/[^a-z]+/).filter((word) => word.length > 4 && !['chapter', 'lecture', 'notes', 'reading', 'slides', 'introduction'].includes(word))
  for (const [week, titles] of topics) if (words.some((word) => titles.join(' ').toLowerCase().includes(word))) return week
  return null
}

function placeExams(mentions: ExamMention[], calendar: Calendar, weekCount: number, clamp: (week: number) => number, warnings: string[]): DraftExam[] {
  const midterms = mentions.filter((mention) => mention.kind === 'midterm')
  const hasFinal = mentions.some((mention) => mention.kind === 'final')
  const exams = mentions.map((mention, index): DraftExam & { isGuess: boolean } => {
    const date = mention.date ?? weekdayDate(calendar, mention.week, mention.weekday)
    const known = (date ? calendar.weekOf(date) : null) ?? mention.week
    const order = (mention.number ?? midterms.indexOf(mention) + 1) / (midterms.length + 1)
    const week = clamp(known ?? (mention.kind === 'final' ? weekCount : Math.max(1, weekCount * order)))
    const isLast = !hasFinal && mention.number === midterms.length && mention.number > 1 && week === weekCount
    return { id: `exam-${index + 1}`, title: mention.title, kind: isLast ? 'final' : mention.kind, week, date, isGuess: known === null, ...doubtOf(mention.doubt ?? (known === null ? 'No date was given, so this week is a guess.' : null)) }
  })
  const guessed = exams.filter((exam) => exam.isGuess)
  if (guessed.length > 0) warnings.push(`I guessed where ${listTitles(guessed)} goes because no date was given.`)
  return exams
    .sort((a, b) => byWeekThenDate(a, b) || Number(a.kind === 'final') - Number(b.kind === 'final'))
    .map(({ isGuess: _, ...exam }) => exam)
}

function doubtOf(doubt: string | null): { doubt?: string } {
  return doubt ? { doubt } : {}
}

function weekdayDate(calendar: Calendar, week: number | null, weekday: string | null): IsoDate | null {
  if (week === null || weekday === null) return null
  const start = calendar.startOf(week)
  return start ? addDays(schoolMonday(start), WEEKDAYS.indexOf(weekday.slice(0, 3).toLowerCase())) : null
}

function listTitles(items: { title: string }[]): string {
  return listWords(items.map((item) => item.title))
}

function listNames(sources: Source[]): string {
  return listWords(sources.map((source) => source.material.fileName))
}
