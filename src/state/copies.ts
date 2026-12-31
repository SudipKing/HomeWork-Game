import type { Course, Material } from '../contract/course'

/** Compares what the files say, so renaming a copy or saving it with other line breaks does not hide it. */
export function isCopy(a: Material, b: Material): boolean {
  return tidy(a) === tidy(b)
}

/** The class that already uses this document. */
export function classUsing(courses: readonly Course[], material: Material): Course | undefined {
  return courses.find((course) => course.materials.some((used) => isCopy(used, material)))
}

const tidied = new WeakMap<Material, string>()

/** Remembered, because a textbook is long and every file is compared with every other. */
function tidy(material: Material): string {
  let text = tidied.get(material)
  if (text === undefined) tidied.set(material, (text = material.text.replace(/\s+/g, ' ').trim()))
  return text
}
