// A block's drawing (`figure`): one inline SVG that fills the card. Viewers
// show it as an image, which is strict XML without scripts or outside files:
// markup with a mistake shows nothing at all, and no browser says why. So
// this checks the markup, without a DOM: the library runs anywhere.

/** Longest `figure`, in characters: a drawing, not a traced picture. */
export const MAX_FIGURE_LENGTH = 16384

const SVG_NS = 'http://www.w3.org/2000/svg'
const NAME = '[A-Za-z_][\\w.-]*(?::[A-Za-z_][\\w.-]*)?'
const OPEN_TAG = new RegExp(`^<(${NAME})((?:\\s+${NAME}\\s*=\\s*(?:"[^"<]*"|'[^'<]*'))*)\\s*(/?)>`)
const CLOSE_TAG = new RegExp(`^</(${NAME})\\s*>`)
const ATTRIBUTE = new RegExp(`(${NAME})\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'g')
// XML knows these five by name; HTML's &nbsp; and the like break the image
const BAD_AMPERSAND = /&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[\da-f]+);)/i
const NUMBER = '[-+]?(?:\\d+\\.?\\d*|\\.\\d+)(?:e[-+]?\\d+)?'
const VIEW_BOX = new RegExp(`^\\s*${NUMBER}(?:(?:\\s+|\\s*,\\s*)${NUMBER}){3}\\s*$`, 'i')

const localName = (name: string) => name.slice(name.indexOf(':') + 1).toLowerCase()

/** An address inside the drawing (`#id`) or a picture embedded as data. */
const isInside = (url: string) => /^\s*(?:#|data:image\/)/i.test(url)

/** A `url(…)` or `@import` in CSS that points outside the drawing. */
function outsideCss(css: string): string | undefined {
  const imported = /@import\b[^;]*/i.exec(css)
  if (imported) return imported[0]
  for (const m of css.matchAll(/url\(\s*(?:&quot;|&apos;|["'])?([^"')]*)/gi)) {
    if (!isInside(m[1]!)) return m[1]!
  }
  return undefined
}

/** What is wrong with a `figure`, as text for the author; empty when it can be shown. */
export function figureProblems(figure: string): string[] {
  const svg = figure.trim()
  if (!/^<svg[\s>/]/.test(svg)) return ['must be one <svg>…</svg> element']
  const problems = new Set<string>()
  if (figure.length > MAX_FIGURE_LENGTH) {
    problems.add(`has ${figure.length} characters, at most ${MAX_FIGURE_LENGTH} allowed: simplify the drawing, round the coordinates or repeat shapes with <use>`)
  }
  const broken = (why: string) => [...problems, `is not well-formed XML, so it would not show: ${why}`]

  const open: string[] = []
  const prefixes = new Set(['xml', 'xmlns'])
  let at = 0
  let closed = false
  while (at < svg.length) {
    if (closed) return [...problems, 'must be one <svg>…</svg> element, with nothing after it']
    const rest = svg.slice(at)
    if (rest[0] !== '<') {
      const next = rest.indexOf('<')
      const text = next < 0 ? rest : rest.slice(0, next)
      if (BAD_AMPERSAND.test(text)) return broken('write "&" as "&amp;", and other characters as themselves instead of named entities like &nbsp;')
      if (open[open.length - 1] === 'style') checkCss(text)
      at += text.length
      continue
    }
    if (rest.startsWith('<!--')) {
      const end = rest.indexOf('-->', 4)
      if (end < 0) return broken('a comment is not closed')
      if (rest.slice(4, end).includes('--')) return broken('a comment contains "--"')
      at += end + 3
      continue
    }
    if (rest.startsWith('<![CDATA[')) {
      const end = rest.indexOf(']]>')
      if (end < 0) return broken('a CDATA section is not closed')
      if (open[open.length - 1] === 'style') checkCss(rest.slice(9, end))
      at += end + 3
      continue
    }
    const close = CLOSE_TAG.exec(rest)
    if (close) {
      const expected = open.pop()
      if (expected !== close[1]) return broken(`</${close[1]}> closes <${expected}>`)
      closed = open.length === 0
      at += close[0].length
      continue
    }
    const tag = OPEN_TAG.exec(rest)
    if (!tag) return broken(`cannot read "${rest.slice(0, 40)}" (attributes need quotes, "<" in text is "&lt;")`)
    const name = tag[1]!
    const attributes = new Map<string, string>()
    for (const m of tag[2]!.matchAll(ATTRIBUTE)) {
      if (attributes.has(m[1]!)) return broken(`<${name}> has "${m[1]}" twice`)
      attributes.set(m[1]!, m[2] ?? m[3]!)
    }
    for (const key of attributes.keys()) if (key.startsWith('xmlns:')) prefixes.add(key.slice(6))
    for (const key of [name, ...attributes.keys()]) {
      const prefix = key.includes(':') ? key.slice(0, key.indexOf(':')) : undefined
      if (prefix && !prefixes.has(prefix)) return broken(`the prefix "${prefix}:" in "${key}" is not declared${prefix === 'xlink' ? '; use plain "href"' : ''}`)
    }
    if (open.length === 0) {
      const viewBox = attributes.get('viewBox')
      if (viewBox === undefined || !VIEW_BOX.test(viewBox)) {
        problems.add('needs a viewBox on its <svg> ("0 0 320 180": four numbers), so it can scale with the block')
      }
      const ns = attributes.get('xmlns')
      if (ns !== undefined && ns !== SVG_NS) problems.add(`has xmlns "${ns}": leave it out or use "${SVG_NS}"`)
    }
    if (localName(name) === 'script') problems.add('must not contain <script>: the drawing is shown as an image')
    for (const [key, value] of attributes) {
      const local = localName(key)
      if (BAD_AMPERSAND.test(value)) return broken(`write "&" in ${key}="${value.slice(0, 40)}" as "&amp;"`)
      if (/^on[a-z]/.test(local)) problems.add(`must not have event handlers (${key} on <${name}>): the drawing is shown as an image`)
      if ((local === 'href' || local === 'src') && !isInside(value)) outside(value)
      else if (!key.startsWith('xmlns')) checkCss(value)
    }
    if (!tag[3]) open.push(name)
    else closed = open.length === 0
    at += tag[0].length
  }
  if (open.length) return broken(`<${open[open.length - 1]}> is not closed`)
  return [...problems]

  function outside(url: string) {
    problems.add(`must not point outside the drawing ("${url.trim().slice(0, 60)}"): only #ids and data: pictures load`)
  }
  function checkCss(css: string) {
    const url = outsideCss(css)
    if (url !== undefined) outside(url)
  }
}
