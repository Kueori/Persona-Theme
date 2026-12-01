import { figure } from './character'

// Builds the underwater scene as one SVG string: a cyan-to-royal-blue gradient,
// cel-shaded ripple streaks funnelling down under the light, and a few bubbles.

const W = 1600
const H = 900

function rng(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

const r = (n: number): string => String(Math.round(n))

type Point = [number, number]

// A smooth closed outline through the points, written with relative moves to keep it short.
function outline(pts: Point[]): string {
  const n = pts.length
  const mid = (i: number): Point => {
    const p = pts[i % n]!
    const q = pts[(i + 1) % n]!
    return [Math.round((p[0] + q[0]) / 2), Math.round((p[1] + q[1]) / 2)]
  }
  let at = mid(0)
  let d = `M${at[0]} ${at[1]}`
  for (let i = 1; i <= n; i++) {
    const c = pts[i % n]!
    const m = mid(i)
    const cx = Math.round(c[0]) - at[0]
    const cy = Math.round(c[1]) - at[1]
    d += `q${cx} ${cy} ${m[0] - at[0]} ${m[1] - at[1]}`.replace(/ -/g, '-')
    at = m
  }
  return d + 'z'
}

function blob(rand: () => number, cx: number, cy: number, rx: number, ry: number): string {
  const n = 6 + Math.floor(rand() * 3)
  const pts: Point[] = []
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2
    const k = 0.6 + rand() * 0.5
    pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k])
  }
  return outline(pts)
}

// A ripple streak: long and thin with pointed ends and wavy, uneven edges.
function streak(rand: () => number, cx: number, cy: number, rx: number, ry: number): string {
  const steps = 3 + Math.floor(rand() * 3)
  const top: Point[] = []
  const bottom: Point[] = []
  for (let i = 1; i < steps; i++) {
    const u = i / steps
    const x = cx - rx + u * rx * 2
    const swell = Math.sin(u * Math.PI) ** 0.7
    const wave = (rand() * 2 - 1) * ry * 0.6
    top.push([x + (rand() * 2 - 1) * rx * 0.08, cy - ry * swell * (0.4 + rand() * 0.8) + wave])
    bottom.push([x + (rand() * 2 - 1) * rx * 0.08, cy + ry * swell * (0.4 + rand() * 0.8) + wave])
  }
  const tip = (rand() * 2 - 1) * ry
  return outline([[cx - rx, cy + tip], ...top, [cx + rx, cy - tip], ...bottom.reverse()])
}

type Spot = { x: number; y: number; rx: number; ry: number }

// Draws every spot as a streak. Each frame seed redraws the same spots a little
// differently, so stepping between frames looks hand-animated.
function drawStreaks(spots: Spot[], frame: number): string {
  const rand = rng(1000 + frame * 7919)
  let d = ''
  for (const s of spots) {
    const x = s.x + (frame === 0 ? 0 : (rand() * 2 - 1) * 7)
    const y = s.y + (frame === 0 ? 0 : (rand() * 2 - 1) * 2.5)
    d += streak(rand, x, y, s.rx * (0.88 + rand() * 0.24), s.ry * (0.85 + rand() * 0.3))
  }
  return d
}

// Where the light comes down through the surface, as a share of the width.
const FUNNEL_X = W * 0.72

// Ripple spots across the whole surface, thickest at the very top.
function surfaceSpots(seed: number, count: number): Spot[] {
  const rand = rng(seed)
  const spots: Spot[] = []
  for (let i = 0; i < count; i++) {
    const t = rand() ** 1.6
    spots.push({ x: -120 + rand() * (W + 240), y: 4 + t * 110, rx: 40 + rand() * 120 * (1 - t * 0.6), ry: 4 + rand() * 10 * (1 - t * 0.5) })
  }
  return spots
}

// Ripple spots gathered into a downward-pointing funnel under the light.
function funnelSpots(seed: number, count: number, depth: number): Spot[] {
  const rand = rng(seed)
  const spots: Spot[] = []
  for (let i = 0; i < count; i++) {
    const t = rand() ** 1.6
    const half = 400 * (1 - t) + 40
    spots.push({
      x: FUNNEL_X + (rand() * 2 - 1) * half * (0.4 + rand() * 0.6),
      y: 12 + t * depth,
      rx: 24 + rand() * 80 * (1 - t * 0.5),
      ry: 4 + rand() * 11 * (1 - t * 0.5),
    })
  }
  return spots
}

// One layer as three hand-drawn frames stepped in turn; only the first shows with motion off.
function framed(cls: string, spots: Spot[]): string {
  return (
    `<path class="fr fr0 ${cls}" d="${drawStreaks(spots, 0)}"/>` +
    `<path class="fr fr1 ${cls}" visibility="hidden" d="${drawStreaks(spots, 1)}"/>` +
    `<path class="fr fr2 ${cls}" visibility="hidden" d="${drawStreaks(spots, 2)}"/>`
  )
}

// The top edge of the surface: a lighter band with a wavy lower edge.
function surfaceBand(): string {
  const rand = rng(41)
  let d = `M-40 0H${W + 40}V${r(40 + rand() * 30)}`
  for (let x = W + 40; x > -40; x -= 80) {
    const y = 30 + rand() * 50 + (Math.abs(x - FUNNEL_X) < 360 ? 30 : 0)
    d += `Q${r(x - 40)} ${r(y + (rand() * 2 - 1) * 18)} ${r(x - 80)} ${r(y)}`
  }
  return d + 'Z'
}

// Little clusters of bubbles that rise to the surface, fade there, and start again below.
function bubbles(): string {
  const rand = rng(7)
  let out = ''
  for (let i = 0; i < 14; i++) {
    const x = 450 + rand() * 1100
    const y = 260 + rand() * 300
    const rise = y - 70 - rand() * 40
    const dur = 3 + rand() * 2.5
    const size = 6 + rand() * 8
    const parts: { x: number; y: number; s: number; squash: number }[] = [{ x, y, s: size, squash: 0.75 + rand() * 0.3 }]
    const extra = Math.floor(rand() * 3)
    for (let k = 0; k < extra; k++) {
      parts.push({ x: x + (rand() * 2 - 1) * size * 1.2, y: y + size * (1.3 + k * 1.1 + rand() * 0.6), s: size * (0.4 + rand() * 0.4), squash: 0.9 })
    }
    let frames = ''
    for (let f = 0; f < 3; f++) {
      const shape = rng(5000 + i * 31 + f * 977)
      const d = parts.map(p => blob(shape, p.x, p.y, p.s * (0.9 + shape() * 0.2), p.s * p.squash * (0.9 + shape() * 0.2))).join('')
      frames += `<path class="fr fr${f} bubble"${f === 0 ? '' : ' visibility="hidden"'} d="${d}"/>`
    }
    out +=
      `<g class="rise" style="animation-duration:${(dur).toFixed(1)}s;animation-delay:${(-rand() * dur).toFixed(1)}s;--d:${r(rise)}px">` +
      `<g class="wiggle" style="animation-duration:${(0.8 + rand() * 0.6).toFixed(1)}s;--p:0.375s">${frames}</g></g>`
  }
  return out
}

export const LIMIT = 131072

export { prepareCharacter } from './character'

export function buildScene(character?: string): string {
  return SCENE_TOP + (character === undefined ? '' : figure(character)) + SCENE_BOTTOM
}

const SCENE_TOP = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMinYMid slice">
<defs>
<linearGradient id="sea" x1="0" y1="0" x2="0" y2="1">
<stop offset="0" stop-color="#0ef0fc"/>
<stop offset="0.11" stop-color="#1ae0f8"/>
<stop offset="0.17" stop-color="#0b98fa"/>
<stop offset="0.22" stop-color="#0985ed"/>
<stop offset="0.28" stop-color="#0877da"/>
<stop offset="0.33" stop-color="#0565cd"/>
<stop offset="0.39" stop-color="#0258c3"/>
<stop offset="0.5" stop-color="#0044be"/>
<stop offset="0.61" stop-color="#0033b9"/>
<stop offset="0.72" stop-color="#0023b5"/>
<stop offset="0.83" stop-color="#0013b2"/>
<stop offset="1" stop-color="#0003ad"/>
</linearGradient>
</defs>
<style>
.band { fill: #3ff4ff; }
.light { fill: #8ffaff; }
.bright { fill: #c8feff; }
.strand { fill: #1597ee; }
.bubble { fill: #3d9df5; opacity: 0.55; }
.drift-a { animation: drift-a 9s ease-in-out infinite alternate; }
.drift-b { animation: drift-b 7s ease-in-out infinite alternate; }
.wob-a { animation: wob 5s ease-in-out infinite alternate; }
.wob-b { animation: wob 5s ease-in-out -2.5s infinite alternate-reverse; }
.rise { animation: rise 4s cubic-bezier(0.4, 0, 0.8, 0.6) infinite; }
.wiggle { animation: wiggle 1s ease-in-out infinite alternate; }
.rock { animation: rock 5.6s ease-in-out infinite alternate; }
.drift { animation: drift 3.9s ease-in-out infinite alternate; }
.fr { animation: show3 var(--p, 1.2s) step-end infinite; }
.fr1 { animation-delay: calc(var(--p, 1.2s) * -0.6667); }
.fr2 { animation-delay: calc(var(--p, 1.2s) * -0.3333); }
@media (max-aspect-ratio: 3/2) { .funnel { transform: translateX(-200px); } }
@media (max-aspect-ratio: 1/1) { .funnel { transform: translateX(-420px); } }
@keyframes show3 { 0% { visibility: visible; } 33.333% { visibility: hidden; } 100% { visibility: hidden; } }
@keyframes drift-a { from { transform: translateX(-24px); } to { transform: translateX(24px); } }
@keyframes drift-b { from { transform: translateX(18px); } to { transform: translateX(-18px); } }
@keyframes wob { from { transform: translateX(-12px) scaleY(0.97); opacity: 0.75; } to { transform: translateX(12px) scaleY(1.03); opacity: 1; } }
@keyframes rise { 0% { transform: translateY(0px); opacity: 0; } 15% { opacity: 1; } 80% { opacity: 1; } 100% { transform: translateY(calc(var(--d) * -1)); opacity: 0; } }
@keyframes wiggle { from { transform: translateX(-4px); } to { transform: translateX(4px); } }
@keyframes rock { from { transform: rotate(-2.5deg); } to { transform: rotate(2deg); } }
@keyframes drift { from { transform: translate(-8px, 6px); } to { transform: translate(6px, -8px); } }
</style>
<rect width="${W}" height="${H}" fill="url(#sea)"/>
<g class="drift-a"><path class="band" d="${surfaceBand()}"/></g>
<g class="drift-a">${framed('light', surfaceSpots(3, 60))}</g>
<g class="funnel">
<g class="wob-a">${framed('light', funnelSpots(11, 80, 290))}</g>
<g class="drift-b"><path class="strand" d="${drawStreaks(funnelSpots(5, 50, 230), 0)}"/></g>
<g class="wob-b">${framed('bright', funnelSpots(17, 55, 190))}</g>
</g>
<g>${bubbles()}</g>
`

const SCENE_BOTTOM = `</svg>`

export const SCENE = buildScene()
