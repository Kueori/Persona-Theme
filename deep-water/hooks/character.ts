// Turns a person's own traced SVG into something the backdrop can draw: cleaned,
// simplified to fit the size limit, trimmed of the light rim a trace leaves, and placed.

const SCENE_W = 1600
const SCENE_H = 900

// Placement. ROTATION turns the drawing (-90 is a quarter turn counter-clockwise, 0 leaves it).
// With 0 the drawing covers the scene the way its own frame does; with -90 its width runs up the left edge.
const ROTATION: 0 | -90 = 0

// Where the character rocks from, in scene units (the scene is 1600 by 900).
const PIVOT = ROTATION === 0 ? '620px 0px' : '250px 150px'

// The white area behind the character, as in the video: everything left of a slope from
// SLOPE_TOP_X at the top edge to SLOPE_BOTTOM_X at the bottom edge, in scene units.
// SLOPE_COLOR 'none' turns it off.
const SLOPE_TOP_X = 700
const SLOPE_BOTTOM_X = 110
const SLOPE_COLOR: string = '#f7fafa'

// Trace colour layers left out, by fill colour.
const HIDDEN_FILLS = ['#0faff0', '#226f95']

// Trace colours swapped for another, as { '#from': '#to' }.
// The darkest hair blue fades into the sea from the middle of the screen down (HAIR_SEA below).
const RECOLORED_FILLS: Record<string, string> = { '#044aba': 'url(#hairsea)' }

// How far the light rim is trimmed back, in drawing units after scaling to DRAWING_WIDTH.
// Only the lightest colour touching the outside is trimmed; coloured parts keep their full size.
const RIM_TRIM = 14

// After the rim is trimmed, the edge pixels where it met a colour are half white and survive as a
// thin light seam against the water. This shaves that one-pixel fringe off, in drawing units. 0 turns it off.
const EDGE_CHOKE = 1.5

// The drawing is rescaled to this width before its numbers are rounded to whole units.
const DRAWING_WIDTH = 2000

// Points closer than this to a straight line are dropped, in drawing units. Higher is smaller but rougher.
const SIMPLIFY = 0.9

// Specks smaller than this area, in square drawing units, are dropped.
const MIN_AREA = 6

const REFUSED = [/<image\b/i, /feImage/i, /foreignObject/i, /data:/i, /base64/i, /@font-face/i, /@import/i, /\\/, /<!\[CDATA\[/i, /&#/]

type Pt = [number, number]

function tokens(d: string): (string | number)[] {
  const out: (string | number)[] = []
  for (const m of d.matchAll(/[a-zA-Z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g)) {
    const t = m[0]
    out.push(/[a-zA-Z]/.test(t) ? t : Number(t))
  }
  return out
}

function cubic(a: Pt, b: Pt, c: Pt, d: Pt, into: Pt[]): void {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]) + Math.hypot(c[0] - b[0], c[1] - b[1]) + Math.hypot(d[0] - c[0], d[1] - c[1])
  const n = Math.max(2, Math.min(24, Math.ceil(len / 1.5)))
  for (let i = 1; i <= n; i++) {
    const t = i / n
    const u = 1 - t
    into.push([
      u * u * u * a[0] + 3 * u * u * t * b[0] + 3 * u * t * t * c[0] + t * t * t * d[0],
      u * u * u * a[1] + 3 * u * u * t * b[1] + 3 * u * t * t * c[1] + t * t * t * d[1],
    ])
  }
}

// Reads path data into closed polylines, scaled by `s`.
function flatten(d: string, s: number): Pt[][] {
  const tk = tokens(d)
  const shapes: Pt[][] = []
  let cur: Pt[] = []
  let p: Pt = [0, 0]
  let start: Pt = [0, 0]
  let lastCtrl: Pt | null = null
  let lastQuad: Pt | null = null
  let cmd = ''
  let i = 0
  const num = (): number => tk[i++] as number
  const finish = (): void => {
    if (cur.length > 2) shapes.push(cur)
    cur = []
  }
  while (i < tk.length) {
    if (typeof tk[i] === 'string') {
      cmd = tk[i++] as string
    } else if (cmd === 'M') {
      cmd = 'L'
    } else if (cmd === 'm') {
      cmd = 'l'
    }
    const rel = cmd === cmd.toLowerCase()
    const ox = rel ? p[0] : 0
    const oy = rel ? p[1] : 0
    switch (cmd.toUpperCase()) {
      case 'M': {
        finish()
        p = [ox + num() * s, oy + num() * s]
        start = p
        cur = [p]
        lastCtrl = lastQuad = null
        break
      }
      case 'L': {
        p = [ox + num() * s, oy + num() * s]
        cur.push(p)
        lastCtrl = lastQuad = null
        break
      }
      case 'H': {
        p = [(rel ? p[0] : 0) + num() * s, p[1]]
        cur.push(p)
        lastCtrl = lastQuad = null
        break
      }
      case 'V': {
        p = [p[0], (rel ? p[1] : 0) + num() * s]
        cur.push(p)
        lastCtrl = lastQuad = null
        break
      }
      case 'C': {
        const b: Pt = [ox + num() * s, oy + num() * s]
        const c: Pt = [ox + num() * s, oy + num() * s]
        const e: Pt = [ox + num() * s, oy + num() * s]
        cubic(p, b, c, e, cur)
        lastCtrl = c
        lastQuad = null
        p = e
        break
      }
      case 'S': {
        const b: Pt = lastCtrl ? [2 * p[0] - lastCtrl[0], 2 * p[1] - lastCtrl[1]] : p
        const c: Pt = [ox + num() * s, oy + num() * s]
        const e: Pt = [ox + num() * s, oy + num() * s]
        cubic(p, b, c, e, cur)
        lastCtrl = c
        lastQuad = null
        p = e
        break
      }
      case 'Q': {
        const q: Pt = [ox + num() * s, oy + num() * s]
        const e: Pt = [ox + num() * s, oy + num() * s]
        cubic(p, [p[0] + (2 / 3) * (q[0] - p[0]), p[1] + (2 / 3) * (q[1] - p[1])], [e[0] + (2 / 3) * (q[0] - e[0]), e[1] + (2 / 3) * (q[1] - e[1])], e, cur)
        lastQuad = q
        lastCtrl = null
        p = e
        break
      }
      case 'T': {
        const q: Pt = lastQuad ? [2 * p[0] - lastQuad[0], 2 * p[1] - lastQuad[1]] : p
        const e: Pt = [ox + num() * s, oy + num() * s]
        cubic(p, [p[0] + (2 / 3) * (q[0] - p[0]), p[1] + (2 / 3) * (q[1] - p[1])], [e[0] + (2 / 3) * (q[0] - e[0]), e[1] + (2 / 3) * (q[1] - e[1])], e, cur)
        lastQuad = q
        lastCtrl = null
        p = e
        break
      }
      case 'A': {
        i += 5
        p = [ox + num() * s, oy + num() * s]
        cur.push(p)
        lastCtrl = lastQuad = null
        break
      }
      case 'Z': {
        finish()
        p = start
        lastCtrl = lastQuad = null
        break
      }
      default:
        i++
    }
  }
  finish()
  return shapes
}

function simplify(pts: Pt[], eps: number): Pt[] {
  if (pts.length < 4) return pts
  const keep = new Uint8Array(pts.length)
  keep[0] = keep[pts.length - 1] = 1
  // A closed outline starts and ends at the same spot, so split it at the far point first.
  let far = 0
  let best = -1
  for (let k = 1; k < pts.length; k++) {
    const dd = (pts[k]![0] - pts[0]![0]) ** 2 + (pts[k]![1] - pts[0]![1]) ** 2
    if (dd > best) {
      best = dd
      far = k
    }
  }
  keep[far] = 1
  const stack: [number, number][] = [[0, far], [far, pts.length - 1]]
  while (stack.length > 0) {
    const [a, b] = stack.pop()!
    const A = pts[a]!
    const B = pts[b]!
    const dx = B[0] - A[0]
    const dy = B[1] - A[1]
    const len = Math.hypot(dx, dy) || 1
    let idx = -1
    let max = eps
    for (let k = a + 1; k < b; k++) {
      const P = pts[k]!
      const dist = Math.abs(dy * (P[0] - A[0]) - dx * (P[1] - A[1])) / len
      if (dist > max) {
        max = dist
        idx = k
      }
    }
    if (idx >= 0) {
      keep[idx] = 1
      stack.push([a, idx], [idx, b])
    }
  }
  return pts.filter((_, k) => keep[k] === 1)
}

function area(pts: Pt[]): number {
  let sum = 0
  for (let k = 0; k < pts.length; k++) {
    const a = pts[k]!
    const b = pts[(k + 1) % pts.length]!
    sum += a[0] * b[1] - b[0] * a[1]
  }
  return Math.abs(sum) / 2
}

// Rewrites path data as simplified outlines with whole-number steps.
export function compactPath(d: string, scale: number): string {
  let out = ''
  for (const shape of flatten(d, scale)) {
    if (area(shape) < MIN_AREA) continue
    const pts = simplify(shape, SIMPLIFY).map(([x, y]): Pt => [Math.round(x), Math.round(y)])
    let at = pts[0]!
    let seg = `M${at[0]} ${at[1]}l`
    let steps = 0
    for (let k = 1; k < pts.length; k++) {
      const q = pts[k]!
      if (q[0] === at[0] && q[1] === at[1]) continue
      seg += `${q[0] - at[0]} ${q[1] - at[1]} `
      at = q
      steps++
    }
    if (steps >= 2) out += seg.trim().replace(/ -/g, '-') + 'z'
  }
  return out
}

function lightness(hex: string): number {
  const n = parseInt(hex.slice(1), 16)
  return ((n >> 16) & 255) / 255 + ((n >> 8) & 255) / 255 + (n & 255) / 255
}

// Cleans a person's own SVG so it can sit inside the scene, or says why it can't.
export function prepareCharacter(source: string): { svg: string } | { problem: string } {
  let svg = source
    .replace(/<\?xml[^>]*\?>/gi, '')
    .replace(/<!DOCTYPE[^>]*>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<metadata[\s\S]*?<\/metadata>/gi, '')
    .replace(/<sodipodi:namedview[\s\S]*?(\/>|<\/sodipodi:namedview>)/gi, '')
    .replace(/\s(?:inkscape|sodipodi):[\w-]+="[^"]*"/gi, '')
    .replace(/\sxmlns:(?:inkscape|sodipodi|rdf|cc|dc)="[^"]*"/gi, '')
    .trim()

  for (const fill of HIDDEN_FILLS) {
    const color = fill.replace('#', '')
    svg = svg.replace(new RegExp(`<path\\b[^>]*fill(?::|=")\\s*#${color}\\b[^>]*?(?:/>|>\\s*</path>)`, 'gi'), '')
  }
  for (const [from, to] of Object.entries(RECOLORED_FILLS)) {
    svg = svg.replace(new RegExp(`(fill(?::|=")\\s*)${from}\\b`, 'gi'), `$1${to}`)
  }

  const open = svg.match(/<svg\b[^>]*>/i)
  if (open === null) {
    return { problem: 'character.svg has no <svg> tag.' }
  }
  const box = open[0].match(/viewBox="\s*([-\d.e]+)[\s,]+([-\d.e]+)[\s,]+([\d.e]+)[\s,]+([\d.e]+)\s*"/i)
  const vb = box === null ? [0, 0, 1000, 1000] : box.slice(1, 5).map(Number)
  const [vx, vy, vw, vh] = vb as [number, number, number, number]

  // Rescale only drawings whose shapes carry no transforms or stroke widths of their own.
  const scale = /transform=|stroke-width/i.test(svg) ? 1 : DRAWING_WIDTH / vw
  svg = svg.replace(/\sd="([^"]*)"/g, (_, value: string) => ` d="${compactPath(value, scale)}"`)

  const aspect = vh / vw
  const width = ROTATION === 0 ? SCENE_W : SCENE_H
  const tag = open[0]
    .replace(/\s(?:width|height|x|y|preserveAspectRatio|viewBox)="[^"]*"/gi, '')
    .replace(
      /<svg\b/i,
      `<svg x="0" y="0" width="${Math.round(width)}" height="${Math.round(width * aspect)}" viewBox="${Math.round(vx * scale)} ${Math.round(vy * scale)} ${Math.round(vw * scale)} ${Math.round(vh * scale)}" preserveAspectRatio="xMidYMid meet"`,
    )

  // The rim is the lightest fill: it is kept only away from the outside edge, while every
  // other colour is kept at full size.
  const fills = [...svg.matchAll(/fill(?::|=")\s*(#[0-9a-f]{6})\b/gi)].map(m => m[1]!.toLowerCase()).filter(f => f !== '#000000')
  const light = fills.length === 0 ? 3 : Math.max(...fills.map(lightness))
  const gain = 8
  const trim =
    RIM_TRIM > 0
      ? `<defs><filter id="dw-trim" x="-2%" y="-2%" width="104%" height="104%" color-interpolation-filters="sRGB">` +
        `<feMorphology in="SourceAlpha" operator="erode" radius="${RIM_TRIM}" result="inner"/>` +
        `<feColorMatrix in="SourceGraphic" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -${gain} -${gain} -${gain} 0 ${(gain * light - 0.1).toFixed(2)}" result="tint"/>` +
        `<feComposite in="tint" in2="SourceAlpha" operator="in" result="ink"/>` +
        `<feMerge result="keep"><feMergeNode in="inner"/><feMergeNode in="ink"/></feMerge>` +
        (EDGE_CHOKE > 0 ? `<feMorphology in="keep" operator="erode" radius="${EDGE_CHOKE}" result="clean"/>` : '') +
        `<feComposite in="SourceGraphic" in2="${EDGE_CHOKE > 0 ? 'clean' : 'keep'}" operator="in"/></filter></defs><g filter="url(#dw-trim)">`
      : ''
  svg = svg.replace(open[0], tag + trim)
  if (trim !== '') {
    svg = svg.replace(/<\/svg>\s*$/i, '</g></svg>')
  }

  for (const pattern of REFUSED) {
    if (pattern.test(svg)) {
      return { problem: `character.svg holds something the app refuses (${pattern.source}). It has to be pure vector: no embedded picture, font or data.` }
    }
  }
  return { svg }
}

// How much the drawing is enlarged from its top-left corner, so the bottom edge it is cut off at
// stays off-screen while it sways. 1 shows the whole drawing; the white slope covers the top and left.
const ZOOM = 1.035

// The hair's darkest blue, kept down to the middle of the screen and then the sea's own colours
// at each height below it, so the hair at the bottom melts into the water. It is laid out in the
// drawing's units (DRAWING_WIDTH across, scaled to the scene and by ZOOM), so y2 is the scene's foot.
const HAIR_SEA =
  `<defs><linearGradient id="hairsea" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="${Math.round(SCENE_H / ((SCENE_W / DRAWING_WIDTH) * ZOOM))}">` +
  '<stop offset="0" stop-color="#044aba"/><stop offset="0.5" stop-color="#044aba"/>' +
  '<stop offset="0.61" stop-color="#0033b9"/><stop offset="0.72" stop-color="#0023b5"/>' +
  '<stop offset="0.83" stop-color="#0013b2"/><stop offset="1" stop-color="#0003ad"/>' +
  '</linearGradient></defs>'

// The character inside its sway: a slow rock from PIVOT and a drift on its own timer.
export function figure(character: string): string {
  const turn = ROTATION === 0 ? '' : ` translate(0 ${SCENE_H}) rotate(${ROTATION})`
  const slope = SLOPE_COLOR === 'none' ? '' : `<path fill="${SLOPE_COLOR}" d="M-40-40H${SLOPE_TOP_X}L${SLOPE_BOTTOM_X} ${SCENE_H + 40}H-40Z"/>`
  return (
    HAIR_SEA +
    slope +
    `<g class="drift"><g class="rock" style="transform-origin:${PIVOT}">` +
    `<g transform="scale(${ZOOM})${turn}">${character}</g></g></g>`
  )
}
