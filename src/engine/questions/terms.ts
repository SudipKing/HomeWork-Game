import type { Sentence } from './corpus'

export interface Definition {
  term: string
  meaning: string
  sentence: Sentence
}

const TERM = "([A-Za-z][\\w'+#-]*(?:\\s[\\w'+#-]+){0,4}?)"
const IS_A = new RegExp(`^(?:(?:an?|the)\\s)?${TERM}(?:\\s\\([^()]{1,40}\\))?,?\\s(?:is|are)\\s(?:defined as\\s|known as\\s)?((?:an?|the|any|one of)\\s[^?!]+)$`, 'i')
const MEANS = new RegExp(`^(?:the term\\s)?(?:(?:an?|the)\\s)?["']?${TERM}["']?(?:\\s\\([^()]{1,40}\\))?\\s(?:refers? to|means?|is defined as|are defined as|describes?|occurs? when|is when)\\s([^?!]+)$`, 'i')
const CALLED = new RegExp(`^([^?!]{25,200}?)\\s(?:is|are)\\scalled\\s(?:an?\\s|the\\s)?${TERM}\\.?$`, 'i')
const GLOSSARY = new RegExp(`^${TERM}\\s?(?::|\\s-)\\s([^?!]+)$`, 'i')
const VAGUE_WORD =
  /^(?:this|that|these|those|it|its|they|there|here|he|she|we|you|who|what|which|when|where|why|how|if|as|in|on|at|by|for|from|to|with|and|or|but|not|so|then|thus|such|another|other|each|every|some|many|most|all|both|one|two|three|first|second|third|next|last|final|main|key|best|only|same|goal|purpose|reason|result|example|examples|note|notes|tip|warning|step|answer|question|problem|idea|point|figure|table|section|following|above|below|definition|summary|important|also|however|because|important|case|way|part|difference|advantage|disadvantage|topic|topics|reading|readings|author|today)$/i
const VERB_WORD = /^(?:is|are|was|were|be|been|has|have|had|do|does|can|could|will|would|may|might|must|should|called|used|makes?|uses?)$/i

export function findDefinitions(sentences: Sentence[]): Definition[] {
  const found = new Map<string, Definition>()
  const repeated = new Set<string>()
  for (const sentence of sentences) {
    const definition = readDefinition(sentence)
    if (!definition) continue
    const key = singular(definition.term)
    if (found.has(key)) repeated.add(key)
    else found.set(key, definition)
    if (found.size >= 200) break
  }
  return [...found.values()]
}

function readDefinition(sentence: Sentence): Definition | null {
  const text = sentence.text
  const called = CALLED.exec(text)
  const match = called ? null : (MEANS.exec(text) ?? IS_A.exec(text) ?? GLOSSARY.exec(text))
  const term = (called?.[2] ?? match?.[1])?.trim()
  const raw = called?.[1] ?? match?.[2]
  if (!term || !raw) return null
  const words = term.split(' ')
  if (words.some((word) => VERB_WORD.test(word)) || words.some((word) => VAGUE_WORD.test(word)) || term.length < 3 || /ly$/.test(term)) return null

  const meaning = trimMeaning(raw)
  if (!meaning) return null
  const wordCount = meaning.split(' ').length
  if (wordCount < 5 || /^(?:not|very|more|less|important|essential|useful|good|great)\b/i.test(meaning)) return null
  // The definition must not contain its own answer.
  const own = words.filter((word) => word.length > 3).map(stem)
  if (contentWords(meaning).some((word) => own.includes(stem(word)))) return null
  return { term: text.startsWith(term) ? tidyTerm(term) : term, meaning, sentence }
}

function trimMeaning(raw: string): string | null {
  let meaning = raw.replace(/[.\s]+$/, '')
  if (meaning.length > 150) {
    const cuts = [...meaning.matchAll(/(?:;|,\s(?:and|but|so|which|where)\b|\sbecause\b)/g)].map((cut) => cut.index)
    const cut = cuts.filter((index) => index >= 40 && index <= 150).at(-1)
    if (cut === undefined) return meaning.length <= 190 ? meaning : null
    meaning = meaning.slice(0, cut)
  }
  return meaning
}

/** Undoes the capital a word only has because it starts the sentence. */
function tidyTerm(term: string): string {
  return /^[A-Z][a-z]/.test(term) && !/\s[A-Z]/.test(term) ? term.charAt(0).toLowerCase() + term.slice(1) : term
}

/** Terms that could both be right for one definition, such as "tree" and "binary tree". */
export function findRelated(definitions: Definition[]): (a: Definition, b: Definition) => boolean {
  const mentions = new Map<Definition, Set<Definition>>()
  for (const definition of definitions) {
    const text = ` ${contentWords(`${definition.meaning} ${definition.sentence.text}`).map(singular).join(' ')} `
    mentions.set(definition, new Set(definitions.filter((other) => other !== definition && text.includes(` ${contentWords(other.term).map(singular).join(' ')} `))))
  }
  const reaches = (from: Definition, to: Definition, depth: number): boolean =>
    mentions.get(from)!.has(to) || (depth > 0 && [...mentions.get(from)!].some((next) => reaches(next, to, depth - 1)))

  return (a, b) => looksAlike(a.term, b.term) || overlap(a.meaning, b.meaning) > 0.5 || reaches(a, b, 1) || reaches(b, a, 1)
}

export function overlap(a: string, b: string): number {
  const [first, second] = [new Set(contentWords(a).map(stem)), new Set(contentWords(b).map(stem))]
  if (first.size === 0 || second.size === 0) return 0
  return [...first].filter((word) => second.has(word)).length / Math.min(first.size, second.size)
}

export function looksAlike(a: string, b: string): boolean {
  const [first, second] = [singular(a), singular(b)]
  if (first.includes(second) || second.includes(first)) return true
  const [lastA, lastB] = [first.split(' ').at(-1)!, second.split(' ').at(-1)!]
  return stem(lastA) === stem(lastB)
}

export function singular(text: string): string {
  return text.toLowerCase().replace(/ies$/, 'y').replace(/(ch|sh|x|ss|z)es$/, '$1').replace(/([^su])s$/, '$1')
}

export function stem(word: string): string {
  return singular(word).slice(0, 6)
}

const SMALL_WORDS = new Set(
  'a an the of in on at by for from to with and or but is are was were be been that which who whose this these those it its as into than then when where while if not no can may will each every any all some such one two more most other their there they has have had do does used uses using'.split(' '),
)

export function contentWords(text: string): string[] {
  return (text.toLowerCase().match(/[a-z][a-z'-]*/g) ?? []).filter((word) => !SMALL_WORDS.has(word))
}
