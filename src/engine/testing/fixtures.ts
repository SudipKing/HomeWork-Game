import type { Material } from '../../contract/course'

export function material(fileName: string, text: string): Material {
  return { id: `test-${fileName}`, fileName, text: text.trim() }
}

export const TABLE = material('css342-syllabus.pdf', `
CSS 342: Data Structures, Algorithms, and Discrete Mathematics I
Autumn 2026 Syllabus
Instructor: R. Placeholder | Email: rp@example.edu
Office hours: Tue 10/6 2:00-3:00pm or by appointment, Room 330
Prerequisite: a grade of 2.0 in CSS 143 or CSS 162
Grading
Homework 40%
Midterm 25%
Final exam 30%
Participation 5%
Late policy
Late homework loses 10% per day. Homework 1 may be resubmitted until Oct 20.
Course Schedule
Week | Dates | Topic | Reading | Assignments
1 | Sep 30 - Oct 2 | Introduction and C++ review | Ch. 1 |
2 | Oct 5 - 9 | Recursion | Chapter 2 (pp. 45-72) | HW1 due Fri Oct 9
3 | Oct 12 - 16 | Algorithm analysis | Ch. 3-4 | Lab 1
4 | Oct 19 - 23 | Linked lists | Ch. 4 | HW2 due Fri Oct 23
5 | Oct 26 - 30 | Midterm review; Midterm exam Friday Oct 30 | |
6 | Nov 2 - 6 | Stacks | Ch. 6 | HW3 due 11/6; Quiz 1
7 | Nov 9 - 13 | Queues (No class Wed Nov 11, holiday) | Ch. 7 |
8 | Nov 16 - 20 | Sorting | Ch. 8 | HW4 due 11/20
9 | Nov 23 - 27 | Hash tables | | Project proposal due Nov 25
10 | Nov 30 - Dec 4 | Trees | Ch. 10 | HW5 due 12/4
11 | Dec 14 | Final exam, 8:00-10:00am | |
`)

export const PROSE = material('MATH 126A.docx', `
MATH 126A - Calculus with Analytic Geometry III
Winter 2027

Welcome to the course! The first day of class is Monday, January 4. The class meets for 10 weeks.

Assessment
There will be a midterm on Thursday, February 4 in class. The final exam is on Monday, March 15, 2027 at 2:30 pm.
Homework is due every Wednesday at 11:59pm. Homework 40%, midterm 25%, final 35%.

Weekly outline

Week 1 (Jan 4-8): Vectors in three dimensions
Read Sections 12.1 and 12.2.
Homework 1 due Wednesday, Jan 13 at 11:59pm.

Week 2 (Jan 11-15): Dot and cross products
Homework 2 due Friday.
Quiz 1 on Thursday, Jan 14.

Week 3 (Jan 18-22): Lines and planes
No class Monday, Jan 18 (holiday)
Homework 3 - Due: 1/27

Week 4 (Jan 25-29): Vector functions and curves
Homework 4 (due Feb 3)

Week 5 (Feb 1-5): Partial derivatives

Week 6 (Feb 8-12): Tangent planes and optimization
Read Section 14.7.

Week 7 (Feb 15-19): Double integrals

Week 8 (Feb 22-26): Polar coordinates
Homework 5 due 2/26.

Week 9 (Mar 1-5): Taylor polynomials

Week 10 (Mar 8-12): Taylor series
Homework 6 due Friday, March 12 at 11:59pm.

Late policy
Late work is not accepted after March 12.
`)

export const NO_MIDTERM = material('syllabus.txt', `
ENGL 201
Writing About Place
Fall Semester 2026
Dr. Placeholder, Tues/Thurs 1:00-2:20

There is no midterm and no final exam in this class.

Schedule
Week 1: Place and memory
- Read "On Maps", pp. 1-20
Week 2: The city essay
- Discussion post due Sunday
Week 3: Drafting
- Essay 1 due Friday, September 18
Week 4: Landscape and language
Week 5: Peer review
- Essay 2 draft due Oct 2
Week 6: Final portfolio
- Final project due October 9 (final paper, 8 pages)

Grading
Essays 60%
Participation 40%
Classes begin August 31.
`)

export const TWO_MIDTERMS = material('BIOL 180 schedule.csv', `
Date | Topic | Reading | Due
Biology 180 Introductory Biology, Spring 2027
Mon 3/29 | Evolution by natural selection | Ch 1 |
Wed 3/31 | Hardy-Weinberg equilibrium | Ch 2 | Problem Set 1
Mon 4/5 | Speciation | Ch 3 |
Wed 4/7 | Phylogenetic trees | Ch 4 | Problem Set 2
Mon 4/12 | Midterm 1 | |
Wed 4/14 | Population growth | Ch 5 |
Mon 4/19 | Species interactions | Ch 6 | Problem Set 3
Wed 4/21 | Food webs | Ch 7 |
Mon 4/26 | Nutrient cycles | Ch 8 | Lab report 1
Wed 4/28 | Midterm 2 | |
Mon 5/3 | Mendelian genetics | Ch 9 |
Wed 5/5 | Linkage | Ch 10 | Problem Set 4
Mon 5/10 | Gene expression | Ch 11 |
Mon 5/17 | Final Exam | |
`)

export const DUE_LIST = material('deadlines.md', `
# CHEM 142 Important dates

* **HW1** - Due: 10/9
* **HW2** - Due: 10/16
* Lab 1 due 2026-10-14, Lab 2 due 2026-10-28
* Quizzes on Oct 12, Nov 2
* Midterm: Friday, Oct 30
* HW3 (20 points) due 11/6
* Final: Dec 16
* Homework 1 due 10/9 at 11:59pm
`)

export const SEMESTER_BREAK = material('HIST 210 syllabus.txt', `
HIST 210 The Ancient Mediterranean
Spring 2027
Week 1 (Jan 11): Bronze Age trade
Week 2 (Jan 18): Greek city-states
Week 3 (Jan 25): Athens and Sparta
Week 4 (Feb 1): Alexander
Week 5 (Feb 8): The Roman Republic
Week 6 (Feb 22): Caesar and Augustus
Essay 1 due Friday
Week 7 (Mar 1): The Empire at its height
Final paper due March 5
`)

export const THIN_HOMEWORK = material('Homework 3.pdf', `
Homework 3: Binary Search
Due Friday, October 16 at 11:59pm

Complete the following problems. Expect to spend about 3 hours.
1. Write a recursive binary search.
2. Prove its running time.
`)

export const WEEK_LINES = material('real.txt', `
CSS 342 Data Structures and Algorithms
Winter 2027
Quarter begins January 4, 2027

Week 1 (Jan 4) Recursion. Read chapter 1.
Week 2 (Jan 11) Linked lists. Read chapter 2. Homework 1 due January 15.
Week 3 (Jan 18) Trees. Quiz 1 January 20.
Week 4 (Jan 25) Heaps. Homework 2 due January 29.
Week 5 (Feb 1) Midterm exam February 4.
Week 6 (Feb 8) Hashing. Read chapter 6.
Week 7 (Feb 15) Graphs. Homework 3 due February 19.
Week 8 (Feb 22) Sorting.
Week 9 (Mar 1) Dynamic programming. Project due March 5.
Week 10 (Mar 8) Final exam March 11.

Recursion is a technique in which a function calls itself to solve a smaller version of the same problem. A base case is the condition that stops the recursion. A linked list is a sequence of nodes where each node stores a value and a pointer to the next node. A binary search tree is a tree in which every left descendant is smaller than its parent. A heap is a complete binary tree that keeps the smallest or largest item at the root. A stack is a collection that removes the most recently added item first. A queue is a collection that removes the oldest item first.
`)

export const NOTES = material('Week 6 stacks and queues.txt', `
Stacks and Queues

A stack is a linear collection in which the last item added is the first one removed.
A queue is a linear collection in which the first item added is the first one removed.
A deque is a sequence that allows insertion and removal at both ends.
Recursion refers to a function solving a problem by calling itself on a smaller input.
A hash function is a rule that maps a key to a position in a fixed range.
A collision refers to two different keys landing in the same bucket.
The load factor is the ratio of stored entries to available buckets.
An invariant is a condition that stays true before and after every loop iteration.
Amortized cost means the average cost per operation across a long sequence of operations.
The operating system keeps a stack of active function calls while a program is running.
A web browser can store visited addresses on a stack so the back button works quickly.
A printer usually places waiting documents in a queue so that the oldest document prints before the newer ones.
The compiler reads each token and checks the bracket against the one at the top of the pile.
When the array is full, the program copies every element into a buffer that is twice as large.
Resizing the buffer by a constant amount makes the copy slow over many insertions.
The pointer to the front of the list moves forward whenever an element is removed.
Grading: Homework is worth 40% and the midterm is a 25% exam.
Office hours are a good time to ask the instructor questions.
`)
