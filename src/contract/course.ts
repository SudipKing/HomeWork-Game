export type TaskKind = 'reading' | 'homework' | 'quiz' | 'project' | 'lab' | 'discussion' | 'study'
export type ExamKind = 'midterm' | 'final'

/** Calendar date as YYYY-MM-DD, never a Date, so time zones cannot shift a deadline. */
export type IsoDate = string

export interface Material {
  id: string
  fileName: string
  text: string
}

export interface FileFailure {
  fileName: string
  reason: string
}

export interface DraftTask {
  id: string
  title: string
  kind: TaskKind
  week: number
  due: IsoDate | null
  minutes: number
  details: string
  /** Why the due date or week may be wrong, for the student to check. */
  doubt?: string
}

export interface DraftExam {
  id: string
  title: string
  kind: ExamKind
  /** The exam's floor comes after this week's room. */
  week: number
  date: IsoDate | null
  /** Why the date may be wrong, for the student to check. */
  doubt?: string
}

/** What the engine understood. The student corrects this before the house is built. */
export interface CourseDraft {
  code: string
  title: string
  startDate: IsoDate | null
  weekCount: number
  weekTopics: Record<number, string>
  tasks: DraftTask[]
  exams: DraftExam[]
  warnings: string[]
}

export interface Task extends DraftTask {
  coins: number
}

export interface Room {
  id: string
  week: number
  topic: string
  startDate: IsoDate | null
  tasks: Task[]
}

export interface Boss {
  id: string
  name: string
  exam: DraftExam
  /** Weeks this exam covers. */
  weeks: number[]
  coins: number
}

export type Floor =
  | { id: string; kind: 'weeks'; name: string; rooms: Room[] }
  | { id: string; kind: 'exam'; name: string; boss: Boss }

/** Floors run bottom to top: weeks, midterm, weeks, final. */
export interface Course {
  id: string
  plot: number
  code: string
  title: string
  floors: Floor[]
  materials: Material[]
}

/** What newly added files would change in a class that is already built. */
export interface CourseUpdates {
  tasks: DraftTask[]
  dates: { itemId: string; title: string; from: IsoDate | null; to: IsoDate }[]
}

export interface Question {
  id: string
  prompt: string
  choices: string[]
  answer: number
  explanation: string
  week: number | null
}
