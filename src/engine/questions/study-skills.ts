import type { Candidate } from './candidate'

type Skill = [prompt: string, answer: string, wrong: [string, string, string, string], explanation: string]

const SKILLS: Skill[] = [
  ['What is spaced practice?', 'Spreading study sessions over several days', ['Studying in one long session', 'Leaving wide margins in your notes', 'Sitting far from other students', 'Reading only the first page of each chapter'], 'Coming back to material after a gap helps you remember it longer.'],
  ['What is retrieval practice?', 'Recalling an idea from memory without looking', ['Copying your notes neatly', 'Rereading a page several times', 'Collecting every handout in one folder', 'Highlighting each key sentence'], 'Pulling an answer out of memory strengthens it more than rereading.'],
  ['What is cramming?', 'Packing most of your studying in right before the exam', ['Studying a little every day', 'Explaining an idea to a friend', 'Testing yourself each week', 'Mixing several problem types over a month'], 'Cramming fades fast compared with spreading the same time out.'],
  ['What is interleaving?', 'Mixing different kinds of problems in one session', ['Doing one kind of problem over and over', 'Putting blank paper between pages', 'Studying while watching a show', 'Skipping every second problem'], 'Mixing types makes you practice choosing the right method.'],
  ['What does self-explanation mean when you study?', 'Putting each step into your own words', ['Reading the text out loud exactly as written', 'Asking someone else to solve it', 'Memorizing the page numbers', 'Copying the solution twice'], 'Explaining why a step works shows you what you do not understand yet.'],
  ['In the Cornell method, what goes in the narrow left column?', 'Cue words and questions', ['A full copy of the lecture', 'The page summary', 'The homework solutions', 'Only the date and your name'], 'The left column holds cues, the wide column holds notes and the bottom holds a summary.'],
  ['In the Pomodoro technique, how long is a standard work session?', '25 minutes', ['5 minutes', '60 minutes', '90 minutes', '3 hours'], 'A standard round is 25 minutes of work and then a 5 minute break.'],
  ['What is an error log?', 'A list of your past mistakes and how to fix them', ['A list of typos in the textbook', 'A record of days you missed', 'A chart of other students\' scores', 'A list of software crashes'], 'Reviewing your own mistakes points you at what to study next.'],
  ['What is the "illusion of competence" in studying?', 'Feeling you know something because it looks familiar', ['Being nervous before a test', 'Knowing more than you think', 'Guessing right on a hard question', 'Forgetting something you never read'], 'Familiar is not the same as known. Test yourself with the notes closed.'],
  ['What does the forgetting curve describe?', 'How memory fades over time without review', ['How grades are adjusted after an exam', 'How reading speed grows with age', 'How long a lecture should last', 'How many pages fit in one notebook'], 'Memory drops quickly at first, which is why early review helps.'],
  ['What is the main idea of the Feynman technique?', 'Explain the topic simply, then fix the gaps you find', ['Read the topic faster each time', 'Memorize the exact wording', 'Study only with music playing', 'Skip anything that seems hard'], 'If you cannot explain it simply, you have found what to study.'],
  ['What is active reading?', 'Asking and answering questions about the text as you go', ['Reading while walking', 'Reading as fast as possible', 'Reading only the bold words', 'Listening to the text while asleep'], 'Questions keep your attention on meaning rather than on the words.'],
  ['What does "chunking" mean for memory?', 'Grouping small pieces into larger meaningful units', ['Tearing long chapters out of a book', 'Eating during a study session', 'Learning items in random order', 'Studying one letter at a time'], 'A few meaningful groups are easier to hold in mind than many loose facts.'],
  ['What is a mnemonic?', 'A memory aid such as a rhyme or acronym', ['A type of exam booklet', 'A note taken by a classmate', 'A list of due dates', 'A machine that grades tests'], 'Mnemonics tie new facts to something easier to remember.'],
]

export function skillCandidates(): Candidate[] {
  return SKILLS.map(([prompt, answer, wrong, explanation], index) => ({
    fact: `skill:${index}`,
    tier: 'skills',
    week: null,
    prompt: `Study skills: ${prompt}`,
    answer,
    wrong: [...wrong],
    explanation,
  }))
}
