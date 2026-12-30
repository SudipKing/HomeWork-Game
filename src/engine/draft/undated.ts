import type { TaskKind } from '../../contract/course'
import { listWords } from './lines'

const GRADED: [pattern: RegExp, name: string, kinds: TaskKind[]][] = [
  [/\bhomeworks?\b|\bproblem sets?\b|(?<!reading |lab |writing )\bassignments\b/i, 'homework', ['homework']],
  [/\b(?:course|group|final|term|class|team) projects?\b|\bprojects?\b(?=[^a-z]{0,12}\d{1,3}\s?%)/i, 'a course project', ['project']],
  [/\bquiz(?:zes)?\b/i, 'quizzes', ['quiz']],
  [/\blabs?\b(?: reports?| assignments?)?/i, 'labs', ['lab']],
  [/\b(?:essays?|(?:term|research) papers?)\b/i, 'essays or papers', ['homework']],
  [/\bpresentations?\b/i, 'a presentation', ['project']],
  [/\bdiscussions?(?: posts?)?\b/i, 'discussions', ['discussion']],
]
const PERCENT = /(?<![\d.-])(\d{1,3})\s?%/
/** Outside a percentage table, only these phrasings show that something is graded. */
const EVALUATED = /\b(?:evaluated|graded|grades?|assessed|consists? of|required)\b/i

/** Names graded work that the files mention without any date, so the student knows to look for it. */
export function findUndated(lines: string[], kinds: ReadonlySet<TaskKind>): string | null {
  const found = new Map<string, string>()
  lines.forEach((line, index) => {
    const isList = line.length < 160 && PERCENT.test(line) && !/\b(?:late|per day|penalty|deduct|lose)/i.test(line)
    const isSentence = EVALUATED.test(`${lines[index - 1] ?? ''} ${line}`) && line.length < 400
    if (!isList && !isSentence) return
    for (const [pattern, name, own] of GRADED) {
      const match = pattern.exec(line)
      if (!match || own.some((kind) => kinds.has(kind))) continue
      const after = line.slice(match.index).search(PERCENT)
      const percent = isList && after !== -1 && after < 60 ? PERCENT.exec(line.slice(match.index))![1] : null
      if (!isList && name !== 'homework' && name !== 'a course project') continue
      if (percent || !found.has(name)) found.set(name, percent ? `${name} (${percent}%)` : name)
    }
  })
  if (found.size === 0) return null
  const names = listWords([...found.values()], 6)
  const isPlural = found.size > 1 || !/^(?:homework|a )/.test(names)
  const place = lines.some((line) => /\bcanvas\b/i.test(line)) ? 'Canvas' : 'your course site'
  return `${names.charAt(0).toUpperCase()}${names.slice(1)} ${isPlural ? 'are' : 'is'} mentioned without due dates. Check ${place} and add ${isPlural ? 'them' : 'it'}.`
}
