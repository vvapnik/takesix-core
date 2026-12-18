import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { figureProblems, MAX_FIGURE_LENGTH, validateDocument } from '../src/index.js'

const svg = (inside = '', attributes = 'viewBox="0 0 320 180"') => `<svg ${attributes}>${inside}</svg>`
const withFigure = (figure: unknown, more = {}) =>
  ({ takesix: '1.3', title: 'T', blocks: [{ id: 'a', title: 'A', at: 'A1:C3', figure, ...more }] })

describe('figureProblems', () => {
  it('accepts drawings', () => {
    for (const figure of [
      svg(),
      '<svg viewBox="0 0 1 1"/>',
      svg('<rect width="10" height="10"/><text x="1" y="2">R&amp;D &#8212; сеть</text>'),
      svg('<!-- board --><g><path d="M0 0L9 9"/></g>', "xmlns='http://www.w3.org/2000/svg' viewBox='-10,-10,20.5,.5'"),
      svg('<defs><linearGradient id="g"/></defs><rect fill="url(#g)" style="stroke:url(\'#g\')"/><use href="#g"/>'),
      svg('<style>.a{fill:#fff}@media (prefers-color-scheme:dark){.a{fill:#000}}</style>'),
      svg('<style><![CDATA[g > path { fill: red }]]></style>'),
      svg('<image href="data:image/png;base64,AAAA"/>'),
      svg('<use xlink:href="#a"/>', 'viewBox="0 0 1 1" xmlns:xlink="http://www.w3.org/1999/xlink"'),
      `\n  ${svg()}\n`,
    ]) expect(figureProblems(figure), figure).toEqual([])
  })

  const rejects = (figure: string, why: string) => {
    const problems = figureProblems(figure)
    expect(problems, figure).toHaveLength(1)
    expect(problems[0]).toContain(why)
  }

  it('wants one svg element with a viewBox', () => {
    rejects('🖼', 'one <svg>')
    rejects('<svgx viewBox="0 0 1 1"></svgx>', 'one <svg>')
    rejects(svg() + svg(), 'nothing after it')
    rejects(svg('', 'width="10" height="10"'), 'viewBox')
    rejects(svg('', 'viewBox="0 0 10"'), 'viewBox')
    rejects(svg('', 'viewBox="0 0 1 1" xmlns="http://www.w3.org/2000/SVG"'), 'xmlns')
  })

  it('rejects scripts, event handlers and anything outside the drawing', () => {
    rejects(svg('<script>alert(1)</script>'), '<script>')
    rejects(svg('<rect onclick="go()"/>'), 'onclick')
    rejects(svg('<image href="https://example.com/a.png"/>'), 'https://example.com/a.png')
    rejects(svg('<rect fill="url(https://example.com/a.svg#g)"/>'), 'outside the drawing')
    rejects(svg('<style>@import "https://example.com/a.css";</style>'), 'outside the drawing')
    rejects(svg('<style>a{fill:url("a.svg#g")}</style>'), 'outside the drawing')
    // Words in the text are only words
    expect(figureProblems(svg('<text>onclick="x" script</text>'))).toEqual([])
  })

  it('rejects markup an image cannot read', () => {
    rejects(svg('<g><rect/>'), '</svg> closes <g>')
    rejects('<svg viewBox="0 0 1 1"><rect/>', '<svg> is not closed')
    rejects(svg('<rect width=10 />'), 'need quotes')
    rejects(svg('<text>R&D</text>'), '&amp;')
    rejects(svg('<text>a&nbsp;b</text>'), '&nbsp;')
    rejects(svg('<text>a < b</text>'), '&lt;')
    rejects(svg('<rect x="1" x="2"/>'), 'twice')
    rejects(svg('<use xlink:href="#a"/>'), 'plain "href"')
  })

  it('limits the size', () => {
    rejects(svg(' '.repeat(MAX_FIGURE_LENGTH)), `at most ${MAX_FIGURE_LENGTH}`)
  })

  it('stays fast on long broken markup', () => {
    const start = performance.now()
    figureProblems(`<svg viewBox="0 0 1 1">${'<rect x="1" '.repeat(5000)}`)
    figureProblems(`<svg ${'a="1" '.repeat(20000)}`)
    expect(performance.now() - start).toBeLessThan(1000)
  })
})

describe('figure in a document', () => {
  it('goes with an icon, and with children or details', () => {
    expect(validateDocument(withFigure(svg(), { icon: '🔌', details: 'Text' })).issues).toEqual([])
    expect(validateDocument(withFigure(svg(), { children: [{ id: 'c', title: 'C', at: 'A1' }] })).issues).toEqual([])
  })

  it('is an error when it cannot be shown', () => {
    expect(validateDocument(withFigure('<svg></svg>'))).toMatchObject({
      valid: false, issues: [{ code: 'invalid-value', path: '/blocks/0/figure' }],
    })
    expect(validateDocument(withFigure(1)).issues).toMatchObject([{ code: 'invalid-type', path: '/blocks/0/figure' }])
  })

  it('shows in the example', () => {
    const doc = JSON.parse(readFileSync(new URL('../examples/figures.takesix.json', import.meta.url), 'utf8'))
    expect(validateDocument(doc)).toEqual({ valid: true, issues: [] })
  })
})
