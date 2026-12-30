export type Tier = 'definition' | 'term' | 'word' | 'schedule' | 'skills'

export interface Candidate {
  /** Two candidates about the same fact never appear in one fight. */
  fact: string
  tier: Tier
  week: number | null
  prompt: string
  answer: string
  /** At least three. Every entry must be clearly wrong. */
  wrong: string[]
  explanation: string
}
