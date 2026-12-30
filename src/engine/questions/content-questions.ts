import type { Candidate } from './candidate'
import { quote, type Sentence } from './corpus'
import { contentWords, findDefinitions, findRelated, looksAlike, overlap, stem, type Definition } from './terms'

const BLANK = '_____'
const NOUN =
  /\b(?:an?|the|each|every|its|their)\s([a-z]{4,18})(?=[.,;:)]|\s(?:is|are|was|were|of|that|which|in|has|have|can|and|by|from|to)\b)/g
const DULL = new Set(
  'time times example examples case cases number numbers thing things kind type types part parts same other others first second last next most rest result results following above below figure table chapter section page pages question answer problem point points word words name names fact idea ideas order amount lack need form forms place places side sides start beginning middle step steps many more less best only main whole entire total several certain given such very well latter former reason reasons purpose level levels group groups area areas world people person year years century'.split(' '),
)

export function contentCandidates(sentences: Sentence[], weeks: ReadonlySet<number>): Candidate[] {
  const isCovered = (sentence: Sentence) => sentence.week === null || weeks.has(sentence.week)
  const definitions = findDefinitions(sentences)
  return [
    ...definitionCandidates(definitions, isCovered),
    ...clozeCandidates(sentences.filter(isCovered), sentences, definitions),
  ]
}

function definitionCandidates(definitions: Definition[], isCovered: (sentence: Sentence) => boolean): Candidate[] {
  const isRelated = findRelated(definitions)
  return definitions.filter((definition) => isCovered(definition.sentence)).flatMap((definition): Candidate[] => {
    const others = definitions.filter((other) => other !== definition && !isRelated(definition, other))
    if (others.length < 3) return []
    const shared = {
      fact: `term:${definition.term.toLowerCase()}`,
      tier: 'definition' as const,
      week: definition.sentence.week,
      explanation: quote(definition.sentence),
    }
    const sized = others.filter((other) => ratio(other.meaning.length, definition.meaning.length) < 2.2)
    const candidates: Candidate[] = [
      { ...shared, prompt: `Which term fits this description? "${capital(definition.meaning)}"`, answer: definition.term, wrong: others.map((other) => other.term) },
    ]
    if (sized.length >= 3)
      candidates.push({
        ...shared,
        prompt: `How do your course files describe "${definition.term}"?`,
        answer: capital(definition.meaning),
        wrong: sized.map((other) => capital(other.meaning)),
      })
    return candidates
  })
}

function clozeCandidates(covered: Sentence[], all: Sentence[], definitions: Definition[]): Candidate[] {
  const nouns = findNouns(all)
  const terms = definitions.map((definition) => definition.term)
  const defining = new Set(definitions.map((definition) => definition.sentence))
  const candidates: Candidate[] = []

  covered.forEach((sentence, index) => {
    const words = sentence.text.split(' ')
    if (defining.has(sentence) || words.length < 9 || words.length > 34 || !/\.["')]?$/.test(sentence.text)) return
    if (/^(?:it|this|these|those|they|he|she|however|therefore|thus|for example|such|but|and|so|also|then|instead|in this|in that)\b/i.test(sentence.text)) return

    const term = terms.find((each) => countOf(sentence.text, each) === 1)
    const noun = term ? undefined : nounsIn(sentence.text).filter((each) => nouns.has(each) && countOf(sentence.text, each) === 1).at(index % 2 === 0 ? 0 : -1)
    const answer = term ?? noun
    if (!answer) return

    const pool = term ? terms : [...nouns]
    const wrong = pool.filter((each) => isSafeSwap(answer, each, sentence, all)).slice(0, 40)
    if (wrong.length < 3) return
    const key = contentWords(sentence.text).slice(0, 6).join('-')
    candidates.push({
      fact: `sentence:${key}`,
      tier: term ? 'term' : 'word',
      week: sentence.week,
      prompt: `Fill in the blank from your course files: "${blankOut(sentence.text, answer)}"`,
      answer,
      wrong,
      explanation: quote(sentence),
    })
  })
  return candidates
}

function findNouns(sentences: Sentence[]): Set<string> {
  const counts = new Map<string, number>()
  for (const sentence of sentences) for (const noun of nounsIn(sentence.text)) counts.set(noun, (counts.get(noun) ?? 0) + 1)
  return new Set([...counts].sort((a, b) => b[1] - a[1]).slice(0, 150).map(([noun]) => noun))
}

function nounsIn(text: string): string[] {
  return [...text.matchAll(NOUN)].map((match) => match[1]).filter((word) => !DULL.has(word) && !/(?:ly|ing|ed|est)$/.test(word))
}

function isSafeSwap(answer: string, other: string, sentence: Sentence, all: Sentence[]): boolean {
  if (looksAlike(answer, other) || isPlural(answer) !== isPlural(other) || /^[A-Z]/.test(answer) !== /^[A-Z]/.test(other)) return false
  const inside = new Set(contentWords(sentence.text).map(stem))
  if (contentWords(other).some((word) => inside.has(stem(word)))) return false
  // Reject a swap the files themselves treat as interchangeable or use in a near-identical sentence.
  return !all.some((each) => {
    if (each === sentence || countOf(each.text, other) === 0) return false
    const isAlias = countOf(each.text, answer) > 0 && /\b(?:also (?:called|known)|synonym|same as|another name|abbreviat|or simply|equivalent)\b/i.test(each.text)
    return isAlias || overlap(each.text, sentence.text) > 0.7
  })
}

function countOf(text: string, term: string): number {
  const [haystack, needle] = [text.toLowerCase(), term.toLowerCase()]
  let count = 0
  for (let at = haystack.indexOf(needle); at !== -1; at = haystack.indexOf(needle, at + needle.length)) {
    const isWhole = !/[a-z0-9-]/.test(haystack[at - 1] ?? ' ') && !/[a-z0-9-]/.test(haystack[at + needle.length] ?? ' ')
    if (isWhole) count++
  }
  return count
}

function blankOut(text: string, term: string): string {
  const lower = text.toLowerCase()
  let at = lower.indexOf(term.toLowerCase())
  while (at !== -1 && (/[a-z0-9-]/.test(lower[at - 1] ?? ' ') || /[a-z0-9-]/.test(lower[at + term.length] ?? ' '))) at = lower.indexOf(term.toLowerCase(), at + 1)
  // "a" or "an" before the blank would give the answer away.
  const before = text.slice(0, at).replace(/\b(a)n?\s$/i, '$1(n) ')
  return `${before}${BLANK}${text.slice(at + term.length)}`
}

function isPlural(term: string): boolean {
  return /[^su]s$/i.test(term)
}

function ratio(a: number, b: number): number {
  return Math.max(a, b) / Math.min(a, b)
}

function capital(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}
