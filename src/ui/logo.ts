import { staticSvg } from './dom'

const strokes: Record<string, [width: number, path: string]> = {
  S: [58, 'M54 20C48 4 24 -2 12 8C0 19 6 36 22 43C40 51 58 58 54 78C50 98 18 104 4 82'],
  T: [64, 'M2 5C22 1 44 3 62 4M32 4C33 36 31 66 32 98'],
  U: [60, 'M5 3C4 24 3 44 5 64C8 108 54 108 56 64C57 42 56 22 55 3'],
  D: [64, 'M8 4C7 36 9 66 8 97M8 4C84 -8 86 106 8 97'],
  E: [54, 'M52 4L8 4C7 36 8 66 8 97L53 96M8 50L44 48'],
  N: [62, 'M7 98C8 66 6 34 7 4L55 96C56 64 54 32 55 3'],
  H: [62, 'M7 3C8 36 6 66 7 98M55 3C54 36 56 66 55 98M7 52L55 49'],
  L: [54, 'M8 3C7 36 9 66 8 96L53 95'],
  P: [58, 'M8 98C7 66 9 34 8 5C74 -8 74 66 8 57'],
  R: [62, 'M8 98C7 66 9 34 8 5C74 -8 74 62 8 55M30 56L58 98'],
}

const GAP = 26
const leans = [-3, 2, -1.5, 3, -2, 1.5, -2.5]

function word(text: string, className: string): string {
  let x = 0
  const letters = [...text].map((letter, index) => {
    const [width, path] = strokes[letter]
    const lean = leans[index % leans.length]
    const markup = `<g transform="translate(${x} ${index % 2 ? 3 : -2}) rotate(${lean} ${width / 2} 50)"><g class="letter" style="--i:${index}">
      <path class="letter-edge" d="${path}" transform="translate(0 9)"/><path class="letter-edge" d="${path}"/>
      <path class="letter-face" d="${path}"/><path class="letter-shine" d="${path}" transform="translate(-3.5 -4)"/></g></g>`
    x += width + GAP
    return markup
  })
  return `<svg class="logo-word ${className}" viewBox="-22 -24 ${x - GAP + 44} 158" aria-hidden="true">${letters.join('')}</svg>`
}

export function logo(): HTMLElement {
  const heading = document.createElement('h1')
  heading.className = 'logo'
  heading.setAttribute('aria-label', 'Student Helper')
  heading.append(staticSvg(word('STUDENT', 'logo-top')), staticSvg(word('HELPER', 'logo-bottom')))
  return heading
}
