import { expect, test } from 'claude-code/testing'

import { BUBBLES } from './bubbles'
import { PROBLEMS } from './register'
import { buildScene, prepareCharacter, SCENE } from './scene'

test('the dialogue-box bubbles stay inside the app limits', () => {
  for (const rule of [BUBBLES.UserMessage, BUBBLES.AssistantMessage]) {
    const r = rule as unknown as { fill: { vector: { viewBox: [number, number]; slice: number[]; paths: { d: string }[] } } } & Record<string, unknown>
    const v = r.fill.vector
    expect(v.viewBox.every(n => n >= 1 && n <= 256)).toBe(true)
    expect(v.slice.every(n => n >= 0 && n <= 48)).toBe(true)
    expect(v.paths.length <= 64).toBe(true)
    expect(v.paths.every(p => p.d.length <= 16384)).toBe(true)
    for (const key of ['paddingTop', 'paddingBottom', 'paddingLeft', 'paddingRight']) {
      expect((r[key] as number) <= 48).toBe(true)
    }
  }
})

const INKSCAPE = `<?xml version="1.0" encoding="UTF-8"?>
<!-- made in Inkscape -->
<svg width="210mm" height="297mm" viewBox="0 0 210 297" xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" xmlns:sodipodi="http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd">
<sodipodi:namedview id="nv" inkscape:zoom="1"/>
<metadata><rdf:RDF/></metadata>
<path d="M10 10L100 10L50 90Z" fill="#ffffff" inkscape:label="shape"/>
</svg>`

test('an Inkscape trace is cleaned, rescaled and placed over the scene', () => {
  const prepared = prepareCharacter(INKSCAPE)
  expect('svg' in prepared).toBe(true)
  if ('svg' in prepared) {
    expect(prepared.svg).not.toContain('inkscape')
    expect(prepared.svg).not.toContain('210mm')
    expect(prepared.svg).toContain('viewBox="0 0 2000 2829"')
    expect(prepared.svg).toContain('width="1600" height="2263"')
    expect(buildScene(prepared.svg)).toContain('class="rock"')
  }
})

test('paths are simplified into whole-number steps and specks are dropped', () => {
  const prepared = prepareCharacter(
    '<svg viewBox="0 0 2000 1000"><path d="M 0,0 C 333.3,0.01 666.6,-0.02 1000.4,0 L 1000,500.2 L 0.3,500 Z M 5,5 l 0.5,0 l 0,0.5 z"/></svg>',
  )
  const svg = 'svg' in prepared ? prepared.svg : ''
  expect(svg).toContain('d="M0 0l1000 0 0 500-1000 0z"')
})

test('the cyan trace layer is left out', () => {
  const prepared = prepareCharacter(
    '<svg viewBox="0 0 10 10"><path style="fill:#0faff0" d="M0 0L5 5Z"/><path style="fill:#323232" d="M1 1L4 4Z"/></svg>',
  )
  expect('svg' in prepared && prepared.svg).not.toContain('0faff0')
  expect('svg' in prepared && prepared.svg).toContain('323232')
})

test('the skin and grey details stay, and the outer edge is trimmed', () => {
  const prepared = prepareCharacter(
    '<svg viewBox="0 0 10 10"><path style="fill:#eaeaea" d="M0 0H10V10Z"/><path style="fill:#9e9e9e" d="M1 1L4 4Z"/></svg>',
  )
  const svg = 'svg' in prepared ? prepared.svg : ''
  expect(svg).toContain('fill:#eaeaea')
  expect(svg).toContain('fill:#9e9e9e')
  expect(svg).toContain('<g filter="url(#dw-trim)">')
  expect(svg.endsWith('</g></svg>')).toBe(true)
})

test('an SVG with an embedded picture is turned away', () => {
  const prepared = prepareCharacter('<svg viewBox="0 0 10 10"><image href="data:image/png;base64,AAAA"/></svg>')
  expect('problem' in prepared).toBe(true)
})

test('Desktop paints the colors', () => {
  expect(PROBLEMS.filter(line => line.startsWith("Desktop won't paint"))).toEqual([])
})

test('the water leaves at least 60,000 characters for a drawing', () => {
  expect(SCENE.length < 131072 - 60000).toBe(true)
})

test('the backdrop draws the scene on desktop', async ($, on) => {
  on('theme.set', () => ({ value: { isDrawn: true, requestId: 'look' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  const ui = await $.ui.mount({
    plugin: 'deep-water',
    component: 'Backdrop',
    surface: 'desktop',
    props: { scene: 'deep-water', plugin: 'deep-water', glass: { blur: 18, tint: '#05143c', opacity: 0.55 } },
  })

  expect(await ui.find({ type: 'Svg' })).toBeDefined()
  await ui.unmount()
})
