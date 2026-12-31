import { staticSvg } from './dom'

const strokes: Record<string, [width: number, path: string]> = {
  E: [54, 'M52 4L8 4C7 36 8 66 8 97L53 96M8 50L44 48'],
  H: [62, 'M7 3C8 36 6 66 7 98M55 3C54 36 56 66 55 98M7 52L55 49'],
  O: [66, 'M33 3C-6 3 -4 98 33 98C70 98 72 3 33 3'],
  M: [76, 'M6 98C7 66 7 34 9 4L38 62L67 4C69 34 69 66 70 98'],
  W: [82, 'M4 4L21 97L41 36L61 97L78 4'],
  K: [60, 'M8 3C7 36 9 66 8 98M54 4L9 56M25 40L57 98'],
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
  heading.setAttribute('aria-label', 'HomeWork')
  heading.append(staticSvg(word('HOME', 'logo-top')), staticSvg(word('WORK', 'logo-bottom')))
  return heading
}
