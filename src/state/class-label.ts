/** "ENGR 215 Midterm". Leaves titles alone when they already name the class. */
export function classLabel(code: string, title: string): string {
  const squash = (text: string) => text.replace(/[\s_-]/g, '').toLowerCase()
  return !code || squash(title).includes(squash(code)) ? title : `${code} ${title}`
}
