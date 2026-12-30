import { beforeAll, describe, expect, test, vi } from 'vitest'
import { createEngine } from '../engine'
import { makeDocx, makePdf, paragraph, table, type PdfText } from '../testing/files'
import { usePdfWorker } from '../testing/pdf-worker'

// Mammoth's Node build takes "buffer" where its browser build takes "arrayBuffer".
vi.mock('mammoth', async (load) => {
  const { default: mammoth } = await load<{ default: typeof import('mammoth') }>()
  const convertToHtml = (input: { arrayBuffer: ArrayBuffer }, options: object) =>
    mammoth.convertToHtml({ buffer: input.arrayBuffer } as unknown as { arrayBuffer: ArrayBuffer }, options)
  return { default: { ...mammoth, convertToHtml } }
})

beforeAll(usePdfWorker)

const ROWS: [number, string[]][] = [
  [700, ['Week', 'Dates', 'Topic', 'Assignments']],
  [676, ['1', 'Sep 30 - Oct 2', 'Introduction', '']],
  [652, ['2', 'Oct 5 - 9', 'Recursion and the', 'HW1 due Fri Oct 9']],
  [640, ['', '', 'call stack', '']],
  [616, ['3', 'Oct 12 - 16', 'Linked lists', 'HW2 due Fri Oct 16']],
  [592, ['4', 'Oct 19 - 23', 'Midterm exam Friday Oct 23', '']],
]
const COLUMNS = [72, 110, 200, 380]
const TABLE_PAGE: PdfText[] = [
  { x: 72, y: 750, text: 'CSS 342 Data Structures' },
  { x: 72, y: 735, text: 'Autumn 2026' },
  ...ROWS.flatMap(([y, cells]) => cells.flatMap((text, index) => (text ? [{ x: COLUMNS[index], y, text }] : []))),
]

const file = (name: string, content: BlobPart) => new File([content], name)

async function readOne(name: string, content: BlobPart): Promise<string> {
  const { materials, failures } = await createEngine().readFiles([file(name, content)])
  expect(failures).toEqual([])
  return materials[0].text
}

async function failureOf(name: string, content: BlobPart): Promise<string> {
  const { materials, failures } = await createEngine().readFiles([file(name, content)])
  expect(materials).toEqual([])
  return failures[0].reason
}

describe('PDF files', () => {
  test('rebuilds table rows, including wrapped cells', async () => {
    const lines = (await readOne('syllabus.pdf', makePdf([TABLE_PAGE]))).split('\n')
    expect(lines[0]).toBe('CSS 342 Data Structures')
    expect(lines).toContain('Week | Dates | Topic | Assignments')
    expect(lines).toContain('2 | Oct 5 - 9 | Recursion and the call stack | HW1 due Fri Oct 9')
    expect(lines).toContain('3 | Oct 12 - 16 | Linked lists | HW2 due Fri Oct 16')
  })

  test('a PDF goes all the way to a draft', async () => {
    const engine = createEngine()
    const { materials } = await engine.readFiles([file('syllabus.pdf', makePdf([TABLE_PAGE]))])
    const draft = await engine.draftCourse(materials)
    expect(draft).toMatchObject({ code: 'CSS 342', title: 'Data Structures', startDate: '2026-09-30', weekCount: 4 })
    expect(draft.weekTopics[2]).toBe('Recursion and the call stack')
    expect(draft.tasks.filter((task) => task.kind === 'homework').map((task) => [task.title, task.week, task.due])).toEqual([
      ['Homework 1', 2, '2026-10-09'],
      ['Homework 2', 3, '2026-10-16'],
    ])
    expect(draft.exams).toMatchObject([{ kind: 'midterm', week: 4, date: '2026-10-23' }])
  })

  test('uses table borders when columns are tight and cells are centered', async () => {
    const [xs, ys] = [[72, 100, 150, 300], [710, 690, 660, 640]]
    const borders = [...xs.map((x) => [x, 640, x, 710]), ...ys.map((y) => [72, y, 300, y])] as [number, number, number, number][]
    const page: PdfText[] = [
      { x: 74, y: 697, text: 'Week' }, { x: 102, y: 697, text: 'Dates' }, { x: 152, y: 697, text: 'Topic' },
      { x: 74, y: 672, text: '1' }, { x: 102, y: 678, text: 'Jan 4 to' }, { x: 102, y: 666, text: 'Jan 8' },
      { x: 152, y: 678, text: 'Recursion and the' }, { x: 152, y: 666, text: 'call stack' },
      { x: 74, y: 647, text: '2' }, { x: 102, y: 647, text: 'Jan 11-15' }, { x: 152, y: 647, text: 'Trees' },
    ]
    expect((await readOne('a.pdf', makePdf([page], { borders }))).split('\n')).toEqual(['Week | Dates | Topic', '1 | Jan 4 to Jan 8 | Recursion and the call stack', '2 | Jan 11-15 | Trees'])
  })

  test('reads a borderless table whose wrapped cells are centered', async () => {
    const page: PdfText[] = [
      { x: 60, y: 700, text: 'Week' }, { x: 110, y: 700, text: 'Dates' }, { x: 190, y: 700, text: 'Topic' }, { x: 400, y: 700, text: 'Due' },
      { x: 190, y: 682, text: 'Cells and how they' }, { x: 60, y: 676, text: '1' }, { x: 110, y: 676, text: 'Jan 4-8' }, { x: 190, y: 670, text: 'store energy' },
      { x: 400, y: 652, text: 'HW1 due' }, { x: 60, y: 646, text: '2' }, { x: 110, y: 646, text: 'Jan 11-15' }, { x: 190, y: 646, text: 'Tissues' }, { x: 400, y: 640, text: 'Jan 15' },
      { x: 60, y: 622, text: '3' }, { x: 110, y: 622, text: 'Jan 18-22' }, { x: 190, y: 622, text: 'Organs' },
      { x: 60, y: 580, text: 'Read the class site every day for changes to this plan, since dates can move around.' },
    ]
    expect((await readOne('open.pdf', makePdf([page]))).split('\n')).toEqual([
      'Week | Dates | Topic | Due', '1 | Jan 4-8 | Cells and how they store energy |', '2 | Jan 11-15 | Tissues | HW1 due Jan 15', '3 | Jan 18-22 | Organs |',
      'Read the class site every day for changes to this plan, since dates can move around.',
    ])
  })

  test('a Word schedule with paired dates, a clipped line and text after the table', async () => {
    const rows = [
      ['Week', 'Meeting Days', 'Weekly Topics'], ['1', '01/05 & 01/07', 'Overview; Units and error'], ['2', '01/12 & 01/14', 'Chapter 1 - Forces in fluids'],
      ['3', '01/19 & 01/21 (online)', 'Pressure lab methods'], ['4', '01/26 & 01/28', 'Chapter 3 - Pumps; Valves'], ['5', '02/02 & 02/04', 'Midterm review; Midterm on Thursday, 02/04'], ['6', '02/11', 'Final Exam HALL 12'],
    ]
    const xs = [70, 110, 250, 540]
    const top = 700
    const cells = rows.flatMap((row, index) => [
      ...row.map((text, column) => ({ x: xs[column] + 4, y: top - index * 24 - 16, text })),
      // Word leaves this second line in the file although the fixed row height hides it.
      ...(row[0] === '3' ? [{ x: xs[2] + 4, y: top - index * 24 - 29, text: 'Chapter 2 - Flow in pipes' }] : []),
    ])
    const bottom = top - rows.length * 24
    const borders = [...xs.map((x) => [x, bottom, x, top]), ...Array.from({ length: rows.length + 1 }, (_, index) => [xs[0], top - index * 24, xs[3], top - index * 24])] as [number, number, number, number][]
    const page: PdfText[] = [
      { x: 70, y: 770, text: 'BIOE 310: Fluid Systems' }, { x: 70, y: 755, text: 'Winter 2027' }, { x: 70, y: 740, text: 'You are graded on homework, one midterm, one final exam and one course project (in group).' },
      { x: 70, y: 725, text: 'Homework 30%, midterm 30%, final exam 30%. All work is posted on Canvas.' },
      ...cells,
      { x: 70, y: bottom - 30, text: 'SCHEDULE UPDATES' }, { x: 70, y: bottom - 44, text: 'Dates in this plan can move. Updates will be announced in' }, { x: 70, y: bottom - 58, text: 'lecture and posted online.' },
      { x: 70, y: bottom - 72, text: 'Jan. 10 is the last day to leave the course without' }, { x: 70, y: bottom - 86, text: 'paying a fee. More details can be found here' },
    ]
    const engine = createEngine()
    const { materials } = await engine.readFiles([file('plan.pdf', makePdf([page], { borders }))])
    const draft = await engine.draftCourse(materials)
    expect(draft).toMatchObject({ code: 'BIOE 310', startDate: '2027-01-05', weekCount: 6 })
    expect(draft.weekTopics).toEqual({
      1: 'Overview; Units and error', 2: 'Chapter 1 - Forces in fluids', 3: 'Pressure lab methods; Chapter 2 - Flow in pipes', 4: 'Chapter 3 - Pumps; Valves', 5: 'Midterm review',
    })
    expect(draft.tasks.map((task) => `${task.week} ${task.title}`)).toEqual([
      '1 Suggested: review Overview; Units and error', '2 Suggested: read Chapter 1 - Forces in fluids', '3 Suggested: read Chapter 2 - Flow in pipes', '4 Suggested: read Chapter 3 - Pumps', '5 Suggested: Midterm review',
    ])
    expect(draft.exams).toMatchObject([{ kind: 'midterm', week: 5, date: '2027-02-04' }, { kind: 'final', week: 6, date: '2027-02-11' }])
    expect(draft.warnings).toEqual(['Homework (30%) and a course project are mentioned without due dates. Check Canvas and add them.'])
  })

  test('a problem in the reader itself is not blamed on the file', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.resetModules()
    vi.doMock('./pdf', () => ({ readPdf: () => Promise.reject(new Error('Setting up fake worker failed')) }))
    try {
      const { readFiles } = await import('./read-files')
      const { failures } = await readFiles([file('good.pdf', makePdf([TABLE_PAGE]))], () => 'id')
      expect(failures[0].reason).toMatch(/may be fine/)
      expect(log).toHaveBeenCalled()
    } finally {
      vi.doUnmock('./pdf')
      log.mockRestore()
    }
  })

  test('reads every page', async () => {
    const text = await readOne('two.pdf', makePdf([[{ x: 72, y: 700, text: 'The first page has words.' }], [{ x: 72, y: 700, text: 'So does the second.' }]]))
    expect(text).toMatch(/first page has words[\s\S]*So does the second/)
  })

  test('explains scanned, damaged and locked files', async () => {
    expect(await failureOf('scan.pdf', makePdf([[]]))).toMatch(/pictures/)
    expect(await failureOf('bad.pdf', 'not really a pdf')).toMatch(/damaged/)
    expect(await failureOf('locked.pdf', makePdf([TABLE_PAGE], { locked: true }))).toMatch(/password/)
  })
})

describe('Word files', () => {
  test('keeps paragraphs and table rows', async () => {
    const body = paragraph('MATH 126A &amp; friends') + table([['Week', 'Topic'], ['Week 1', 'Vectors'], ['Week 2', 'Planes &lt;b&gt;']])
    expect((await readOne('syllabus.docx', makeDocx(body))).split('\n').filter(Boolean)).toEqual([
      'MATH 126A & friends',
      'Week | Topic',
      'Week 1 | Vectors',
      'Week 2 | Planes <b>',
    ])
  })

  test('explains damaged and old files', async () => {
    expect(await failureOf('bad.docx', 'nope')).toMatch(/damaged/)
    expect(await failureOf('old.doc', 'anything')).toMatch(/\.docx or PDF/)
  })
})

describe('text files', () => {
  test('csv keeps quoted commas and line breaks inside a cell', async () => {
    expect(await readOne('a.csv', 'Week,Topic\r\n1,"Stacks, queues\nand deques"\r\n2,"A ""quoted"" word"\r\n')).toBe(
      'Week | Topic\n1 | Stacks, queues and deques\n2 | A "quoted" word',
    )
  })

  test('html drops scripts and keeps table rows', async () => {
    const html = '<html><head><title>x</title></head><body><script>alert("no")</script><h1>BIO&nbsp;180</h1><table><tr><th>Week</th><th>Topic</th></tr><tr><td>1</td><td>Cells &amp; <b>life</b></td></tr></table><p>3 < 4</p></body></html>'
    expect((await readOne('a.html', html)).split('\n').filter(Boolean)).toEqual(['BIO 180', 'Week | Topic', '1 | Cells & life', '3 < 4'])
  })

  test('one bad file does not stop the others', async () => {
    const { materials, failures } = await createEngine().readFiles([
      file('good.txt', 'Week 1: hello'),
      file('photo.png', 'x'),
      file('empty.txt', ''),
      file('binary.txt', new Uint8Array([1, 0, 2, 0])),
      file('thing.xyz', 'x'),
      file('good.md', '# Week 2'),
    ])
    expect(materials.map((material) => material.fileName)).toEqual(['good.txt', 'good.md'])
    expect(new Set(materials.map((material) => material.id)).size).toBe(2)
    expect(failures.map((failure) => failure.fileName)).toEqual(['photo.png', 'empty.txt', 'binary.txt', 'thing.xyz'])
  })

  test('decodes older Windows text', async () => {
    expect(await readOne('old.txt', new Uint8Array([0x63, 0x61, 0x66, 0xe9]))).toBe('café')
  })
})
