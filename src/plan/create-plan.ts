import type { IsoDate } from '../contract/course'
import type { PlanItem, StudyPlan, StudySettings } from '../contract/plan'

export function createPlan(_items: PlanItem[], _settings: StudySettings, today: IsoDate): StudyPlan {
  return { today, days: [], items: new Map(), chaser: null }
}
