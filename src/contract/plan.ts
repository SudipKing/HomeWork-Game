import type { IsoDate } from './course'

/** A task or an exam. Exams are planned as study time under their boss id. */
export interface PlanItem {
  id: string
  courseId: string
  courseCode: string
  title: string
  due: IsoDate | null
  estimate: number
  logged: number
  done: boolean
  /** Study for an exam must be finished the day before it. */
  exam?: boolean
}

export interface StudySettings {
  /** Minutes free to study, Sunday first, matching Date.getDay(). */
  minutesByWeekday: number[]
}

/** 'past' is an exam whose day has gone by. Unlike overdue work, there is nothing left to hand in. */
export type PlanStatus = 'done' | 'undated' | 'later' | 'start-today' | 'behind' | 'overdue' | 'past'

export interface ItemPlan {
  itemId: string
  remaining: number
  /** Last day work can begin and still be finished on time. */
  startBy: IsoDate | null
  status: PlanStatus
  /** Work left compared with free time left: 0 is relaxed, 1 or more cannot fit. */
  pressure: number
  /** Minutes that cannot fit before the due date. */
  shortfall: number
}

export interface PlanSession {
  itemId: string
  minutes: number
}

export interface PlanDay {
  date: IsoDate
  capacity: number
  sessions: PlanSession[]
}

export type ChaserMood = 'sleepy' | 'awake' | 'hunting' | 'furious'

export interface Chaser {
  itemId: string
  title: string
  /** 0 to 1. Drives both size and speed. */
  threat: number
  mood: ChaserMood
}

export interface StudyPlan {
  today: IsoDate
  /** Starts today and runs to the last due date. */
  days: PlanDay[]
  items: ReadonlyMap<string, ItemPlan>
  /** The most pressing unfinished item, or null when nothing dated is left. */
  chaser: Chaser | null
}
