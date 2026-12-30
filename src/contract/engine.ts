import type { Course, CourseDraft, FileFailure, Material, Question } from './course'

/** Async throughout so an AI-backed engine can replace the built-in rules later. */
export interface Engine {
  readFiles(files: File[]): Promise<{ materials: Material[]; failures: FileFailure[] }>
  draftCourse(materials: Material[]): Promise<CourseDraft>
  buildCourse(draft: CourseDraft, materials: Material[], plot: number): Course
  /** Returns 10 questions. A new seed gives a new mix, for rematches. */
  createQuestions(course: Course, bossId: string, seed: number): Promise<Question[]>
}
