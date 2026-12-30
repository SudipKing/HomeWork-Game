import type { IsoDate, Material } from '../../contract/course'
import { material } from './fixtures'

/** Expected results were written by hand before the parser ever saw these files. One expected year was later corrected. */
export interface AccuracyCase {
  material: Material
  code: string
  startDate: IsoDate | null
  weekCount: number
  /** Title, due date and week. A trailing "?" on the title means the student should be asked to check it. */
  tasks: [title: string, due: IsoDate | null, week: number][]
  exams: [title: string, date: IsoDate | null, week: number][]
}

export const ACCURACY_CASES: AccuracyCase[] = [
  {
    material: material('INFO 200 syllabus.docx', `
INFO 200 A - Intellectual Foundations of Informatics
Winter 2027 | Mon/Wed 10:30-12:20 | MGH 389
Instruction begins Monday, January 4 and the last day of class is Friday, March 12.

How the class works
There is a weekly quiz every Friday, starting January 8 and ending March 5.
Homework is graded on a 4 point scale. Homework is worth 45% of your grade and quizzes 25%.
Late homework is accepted for two days with a 10% penalty.

Exams
Midterm: Wed 2/3, 10:30 AM - 12:20 PM, MGH 389
Final Exam: Tuesday 3/16, 2:30-4:20 PM, KNE 130

Homework due dates
Homework 1 - due before class on Mon 1/11
Homework 2 - due before class on Mon 1/25
Homework 3 - due before class on Friday, Feb 18
Homework 4 - due by 5pm on Mon 3/8
`),
    code: 'INFO 200',
    startDate: '2027-01-04',
    weekCount: 10,
    tasks: [
      ['Homework 1', '2027-01-11', 2], ['Homework 2', '2027-01-25', 4], ['Homework 3?', '2027-02-18', 7], ['Homework 4', '2027-03-08', 10],
      ['Quiz', '2027-01-08', 1], ['Quiz', '2027-01-15', 2], ['Quiz', '2027-01-22', 3], ['Quiz', '2027-01-29', 4], ['Quiz', '2027-02-05', 5],
      ['Quiz', '2027-02-12', 6], ['Quiz', '2027-02-19', 7], ['Quiz', '2027-02-26', 8], ['Quiz', '2027-03-05', 9],
    ],
    exams: [['Midterm', '2027-02-03', 5], ['Final Exam', '2027-03-16', 10]],
  },
  {
    material: material('CSCI 250 assignments.html', `
CSCI 250 Computer Organization, Fall 2026
Classes begin September 2.

Assignment | Points | Released | Due
HW1: Bits and bytes | 20 | 9/4 | 9/14
HW2: Assembly | 20 | 9/14 | 9/28
Lab 1: Debugger | 10 | 9/21 | 9/25
HW3: Caches | 25 | 10/5 | 10/19
Project: Tiny CPU | 100 | 10/19 | 11/20

Exam | Date | Time | Location
Midterm 1 | Thu Oct 8 | 6:00-7:30pm | Hall 101
Midterm 2 | Thu Nov 12 | 6:00-7:30pm | Hall 101
Final | Wed Dec 16 | 8:00-10:00am | TBA
`),
    code: 'CSCI 250',
    startDate: '2026-09-02',
    weekCount: 15,
    tasks: [
      ['Homework 1: Bits and bytes', '2026-09-14', 3], ['Homework 2: Assembly', '2026-09-28', 5], ['Lab 1: Debugger', '2026-09-25', 4],
      ['Homework 3: Caches', '2026-10-19', 8], ['Project: Tiny CPU', '2026-11-20', 12],
    ],
    exams: [['Midterm 1', '2026-10-08', 6], ['Midterm 2', '2026-11-12', 11], ['Final Exam', '2026-12-16', 15]],
  },
  {
    material: material('Canvas export.txt', `
PSYCH 101: Introduction to Psychology
Spring Quarter 2027

Upcoming Assignments

Reading Response 1
Due Apr 2 at 11:59pm | 10 pts
Homework 1: Research methods
Due Apr 9 at 11:59pm | 20 pts
Reading Response 2
Due Apr 16 at 11:59pm | 10 pts
Midterm Exam
Apr 28 at 9:30am | 100 pts
Homework 2: Memory
Due May 7 at 11:59pm | 20 pts
Research Paper
Due May 21 at 11:59pm | 80 pts
Final Exam
Jun 9 at 8:30am | 150 pts
`),
    code: 'PSYCH 101',
    startDate: '2027-03-29',
    weekCount: 10,
    tasks: [
      ['Reading Response 1', '2027-04-02', 1], ['Homework 1: Research methods', '2027-04-09', 2], ['Reading Response 2', '2027-04-16', 3],
      ['Homework 2: Memory', '2027-05-07', 6], ['Research Paper', '2027-05-21', 8],
    ],
    exams: [['Midterm', '2027-04-28', 5], ['Final Exam', '2027-06-09', 10]],
  },
  {
    material: material('SOC 210 week by week.pdf', `
SOC 210 Social Problems Autumn 2026
Week of Topics Due this week
Week of September 28: What is a social problem?
Week of October 5: Poverty and inequality
Response paper 1 due Friday
Week of October 12: Housing
Read Desmond, pp. 1-60
Response paper 2 due Friday, Oct 16
Week of October 19: Health
Midterm exam Thursday in class
Week of October 26: Education
Group presentations October 26-28
Week of November 2: Crime and punishment
Response paper 3 due Fri 11/6
Week of November 9: Work
No class Wednesday (Veterans Day)
Week of November 16: Review and final project workshop
Final project due Monday, November 23 by noon
There is no final exam.
`),
    code: 'SOC 210',
    startDate: '2026-09-28',
    weekCount: 9,
    tasks: [
      ['Response paper 1', '2026-10-09', 2], ['Read Desmond', null, 3], ['Response paper 2', '2026-10-16', 3],
      ['Group presentations', '2026-10-26', 5], ['Response paper 3', '2026-11-06', 6], ['Final project', '2026-11-23', 9],
    ],
    exams: [['Midterm', '2026-10-22', 4]],
  },
  {
    material: material('module handbook.docx', `
Module handbook: HIST 1010 The Making of Modern Europe
Semester 1, 2026-27. Teaching runs from 5 October 2026 to 11 December 2026.
Module convenor: Dr A. Placeholder. Lectures Tuesdays 11:00.

Assessment
Coursework 1 (1,500 words, 30%) - submission deadline 30 October 2026, 17:00
Coursework 2 (2,500 words, 40%) - submission deadline 4 December 2026, 17:00
Exam (30%) - January exam period, date to be confirmed

Lecture programme
Week 1 (w/c 5 October) The Old Regime
Week 2 (w/c 12 October) Revolution in France
Week 3 (w/c 19 October) Napoleon
Week 4 (w/c 26 October) Industrial society
Week 5 (w/c 2 November) 1848
Week 6 (w/c 9 November) Reading week, no lectures
Week 7 (w/c 16 November) Nation states
Week 8 (w/c 23 November) Empire
Week 9 (w/c 30 November) The road to war
Week 10 (w/c 7 December) Conclusions
`),
    code: 'HIST 1010',
    startDate: '2026-10-05',
    weekCount: 10,
    tasks: [['Coursework 1', '2026-10-30', 4], ['Coursework 2', '2026-12-04', 9]],
    exams: [['Exam?', null, 10]],
  },
  {
    material: material('STAT 311 Syllabus.pdf', `
STAT 311 Elements of Statistical Methods
Spring 2027
First day of class: Monday 3/29. Last day of class: Friday 6/4.
Office hours: M 3:30-4:30, W 1:30-2:30 (starting 4/5)

Date Lecture topic Notes
M 3/29 Intro and data types
W 3/31 Graphs HW1 assigned
F 4/2 Center and spread
M 4/5 Probability rules
W 4/7 Conditional probability HW1 due
F 4/9 Bayes' rule
M 4/12 Random variables HW2 assigned
W 4/14 Expected value
F 4/16 Midterm 1 (in class, covers weeks 1-2)
M 4/19 Normal distribution
W 4/21 Sampling HW2 due
F 4/23 Central limit theorem
M 4/26 Confidence intervals
W 4/28 Hypothesis tests HW3 due
F 4/30 Midterm 2
M 5/3 Regression
W 5/5 Regression, continued Project due
The second midterm is the last exam. There is no final exam in this course.
`),
    code: 'STAT 311',
    startDate: '2027-03-29',
    weekCount: 10,
    tasks: [['Homework 1', '2027-04-07', 2], ['Homework 2', '2027-04-21', 4], ['Homework 3', '2027-04-28', 5], ['Project', '2027-05-05', 6]],
    exams: [['Midterm 1', '2027-04-16', 3], ['Midterm 2', '2027-04-30', 5]],
  },
  {
    material: material('BIO 240 syllabus v3 FINAL.docx', `
BIO 240 - Ecology (Fall 2026)
Term: August 31 - December 11, 2026
Important dates (see Canvas for changes)
Lab report 1 due Sept 18
Lab report 2 due Oct 9
Term paper due Nov 20
Midterm exam October 14
Final exam December 16, 1-3 pm, Science 204

Weekly schedule
Week | Topic | Lab | Due
1 (8/31) | What is ecology? | No lab |
2 (9/7) | Climate and biomes | Field safety |
3 (9/14) | Populations | Quadrat sampling | Lab report 1 due Fri Sept 18
4 (9/21) | Competition | Seed germination |
5 (9/28) | Predation | Data workshop | Lab report 2 due Oct 2
6 (10/5) | Mutualism | |
7 (10/12) | Midterm exam Wed Oct 14 | No lab |
8 (10/19) | Communities | Stream survey | Problem set 1 due Mar 23
9 (10/26) | Food webs | Stream survey, part 2 |
`),
    code: 'BIO 240',
    startDate: '2026-08-31',
    weekCount: 9,
    tasks: [
      ['Lab report 1', '2026-09-18', 3], ['Lab report 2?', '2026-10-09', 6], ['Problem set 1?', '2027-03-23', 8], ['Term paper', '2026-11-20', 9],
    ],
    exams: [['Midterm', '2026-10-14', 7], ['Final Exam', '2026-12-16', 9]],
  },
  {
    material: material('PHIL 120 syllabus.md', `
# PHIL 120: Introduction to Logic
**Term:** Winter 2027, January 4 - March 12
**Meets:** TTh 1:30-3:20

## Assignments
- Problem sets are due every Thursday before class, beginning January 14 and ending March 4.
- One short essay (3 pages), due February 12
- Weekly participation is expected.

## Exams
The midterm will be on Tuesday, February 2, and the final exam on Wednesday, March 17 (2:30-4:20, Savery 260).

## Schedule
**Week 1:** Arguments and validity (Ch. 1)
**Week 2:** Truth tables (Ch. 2)
**Week 3:** Truth trees (Ch. 3); no class Tuesday
**Week 4:** Derivations (Ch. 4-5)
**Week 5:** Midterm
**Week 6:** Predicate logic (Ch. 6)
**Week 7:** Quantifiers (Ch. 7)
**Week 8:** Identity (Ch. 8)
**Week 9:** Metalogic
**Week 10:** Review
`),
    code: 'PHIL 120',
    startDate: '2027-01-04',
    weekCount: 10,
    tasks: [
      ['Problem set', '2027-01-14', 2], ['Problem set', '2027-01-21', 3], ['Problem set', '2027-01-28', 4], ['Problem set', '2027-02-04', 5],
      ['Problem set', '2027-02-11', 6], ['Problem set', '2027-02-18', 7], ['Problem set', '2027-02-25', 8], ['Problem set', '2027-03-04', 9],
      ['short essay', '2027-02-12', 6],
    ],
    exams: [['Midterm', '2027-02-02', 5], ['Final Exam', '2027-03-17', 10]],
  },
]
