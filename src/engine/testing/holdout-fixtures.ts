import type { AccuracyCase } from './accuracy-fixtures'
import { material } from './fixtures'

/** Ordinary syllabi, scored 26 of 36 on first contact. The one failure, a flattened week table, was then fixed. */
export const HOLDOUT_CASES: AccuracyCase[] = [
  {
    material: material('CHEM 152 Syllabus Spring 2027.pdf', `
CHEM 152: General Chemistry II
Spring Quarter 2027
Lecture: MWF 9:30-10:20, Bagley 131
Instructor: Dr. Placeholder, office hours Tuesday 1-2 pm
First day of class: March 29

Course grade
Exams (2 x 20%) 40%
Final exam 25%
Homework 15%
Labs 20%

Exam dates
Exam 1: Friday, April 23
Exam 2: Friday, May 21
Final exam: Thursday, June 10, 8:30-10:20 am

Online homework is due Sundays at 11:59 pm.
HW 1 due April 11
HW 2 due April 25
HW 3 due May 9
HW 4 due May 23

Lecture schedule
Week 1: Gases (Ch. 5)
Week 2: Thermochemistry (Ch. 6)
Week 3: Entropy and free energy (Ch. 16)
Week 4: Review and Exam 1
Week 5: Equilibrium (Ch. 12)
Week 6: Acids and bases (Ch. 13)
Week 7: Buffers (Ch. 14)
Week 8: Review and Exam 2
Week 9: Electrochemistry (Ch. 17)
Week 10: Kinetics (Ch. 11)
`),
    code: 'CHEM 152',
    startDate: '2027-03-29',
    weekCount: 10,
    tasks: [['Homework 1', '2027-04-11', 2], ['Homework 2', '2027-04-25', 4], ['Homework 3', '2027-05-09', 6], ['Homework 4', '2027-05-23', 8]],
    exams: [['Exam 1', '2027-04-23', 4], ['Exam 2', '2027-05-21', 8], ['Final Exam', '2027-06-10', 10]],
  },
  {
    material: material('syllabus.docx', `
COMM 220
Public Speaking
Fall 2026, Section 03
Tuesdays and Thursdays, 11:00 a.m. to 12:15 p.m.
Classes start August 25, 2026.

Major assignments
Introduction speech (50 points)
Informative speech (100 points)
Persuasive speech (150 points)
Peer reviews (50 points)

Course calendar
Date | Topic | Assignment due
Aug 25 | Welcome and course overview |
Aug 27 | Finding your voice | Read Chapter 1
Sept 1 | Audience analysis | Read Chapter 2
Sept 3 | Introduction speeches | Introduction speech
Sept 8 | Research and evidence | Read Chapter 4
Sept 10 | Outlining | Informative outline
Sept 15 | Informative speeches, day 1 | Informative speech
Sept 17 | Informative speeches, day 2 | Peer review 1
Sept 22 | Persuasion | Read Chapter 7
Sept 24 | Ethics and logic | Persuasive outline
Sept 29 | Persuasive speeches, day 1 | Persuasive speech
Oct 1 | Persuasive speeches, day 2 | Peer review 2
`),
    code: 'COMM 220',
    startDate: '2026-08-25',
    weekCount: 6,
    tasks: [
      ['Read Chapter 1', '2026-08-27', 1], ['Read Chapter 2', '2026-09-01', 2], ['Introduction speech', '2026-09-03', 2], ['Read Chapter 4', '2026-09-08', 3],
      ['Informative outline', '2026-09-10', 3], ['Informative speech', '2026-09-15', 4], ['Peer review 1', '2026-09-17', 4], ['Read Chapter 7', '2026-09-22', 5],
      ['Persuasive outline', '2026-09-24', 5], ['Persuasive speech', '2026-09-29', 6], ['Peer review 2', '2026-10-01', 6],
    ],
    exams: [],
  },
  {
    material: material('MATH 208 Winter.pdf', `
MATH 208 B Matrix Algebra with Applications
Winter Quarter 2027
Textbook: Linear Algebra, 2nd edition
Grading: Homework 20%, Midterm 1 20%, Midterm 2 20%, Final 40%

Week Dates Sections Notes
1 Jan 4-8 1.1, 1.2 Lines and linear equations
2 Jan 11-15 1.3, 1.4 HW 1 due Wed Jan 13
3 Jan 18-22 2.1 MLK Day, no class Monday. HW 2 due Wed Jan 20
4 Jan 25-29 2.2, 2.3 Midterm 1 on Friday Jan 29
5 Feb 1-5 3.1 HW 3 due Wed Feb 3
6 Feb 8-12 3.2, 3.3 HW 4 due Wed Feb 10
7 Feb 15-19 4.1 Presidents Day, no class Monday
8 Feb 22-26 4.2, 4.3 Midterm 2 on Friday Feb 26
9 Mar 1-5 5.1 HW 5 due Wed Mar 3
10 Mar 8-12 5.2, 6.1 HW 6 due Wed Mar 10
Final exam: Saturday, March 13, 1:30-4:20 pm
`),
    code: 'MATH 208',
    startDate: '2027-01-04',
    weekCount: 10,
    tasks: [
      ['Homework 1', '2027-01-13', 2], ['Homework 2', '2027-01-20', 3], ['Homework 3', '2027-02-03', 5], ['Homework 4', '2027-02-10', 6],
      ['Homework 5', '2027-03-03', 9], ['Homework 6', '2027-03-10', 10],
    ],
    exams: [['Midterm 1', '2027-01-29', 4], ['Midterm 2', '2027-02-26', 8], ['Final Exam', '2027-03-13', 10]],
  },
]
