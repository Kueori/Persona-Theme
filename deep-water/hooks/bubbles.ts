import type { ThemeMessageRule, ThemeStyle } from 'claude-code'

// Dialogue-box bubbles: a navy panel over a tilted light-blue backing plate, a blue pointer
// poking out of the top corner, and a white-edged "next" arrow in the bottom corner.
// The drawing is 240 by 96 units and cut in nine: the corners hold the pointer and the
// arrow at a fixed size, and the edges and middle stretch to fit any message.

const VB: [number, number] = [240, 96]

// Corner insets, in drawing units: top, the pointer's side, bottom, the far side.
const TOP = 34
const POINTER_SIDE = 48
const BOTTOM = 26
const FAR_SIDE = 40

const PANEL = '#1b2570' as const
const EDGE = '#3448c0' as const
const TEXT = '#eef4ff' as const

type P = [number, number]

const path = (pts: P[]): string => 'M' + pts.map(([x, y]) => `${x} ${y}`).join('L') + 'Z'

// The panel's corners, with the pointer on the left. Its top and bottom edges lean a little.
const TL: P = [34, 12]
const TR: P = [231, 10]
const BR: P = [233, 85]
const BL: P = [37, 87]

const along = (a: P, b: P, x: number): P => [x, Math.round((a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0])) * 10) / 10]

function panel(): P[] {
  return [
    [TL[0] + 4, along(TL, TR, TL[0] + 4)[1]],
    [TR[0] - 4, along(TL, TR, TR[0] - 4)[1]],
    [TR[0], TR[1] + 4],
    [BR[0], BR[1] - 4],
    [BR[0] - 4, along(BL, BR, BR[0] - 4)[1]],
    [BL[0] + 4, along(BL, BR, BL[0] + 4)[1]],
    [BL[0], BL[1] - 4],
    [TL[0], TL[1] + 4],
  ]
}

function drawing(withArrow: boolean, mirrored: boolean) {
  const m = (pts: P[]): P[] => (mirrored ? pts.map(([x, y]): P => [VB[0] - x, y]) : pts)
  const d = (pts: P[]): string => path(m(pts))
  const paths: { d: string; color: `#${string}`; strokeWidth?: number }[] = [
    // The backing plate, tilted so it peeks out above the far end and below the pointer end.
    { d: d([[66, 18], [240, 0], [237, 78], [41, 96]]), color: mirrored ? '#5ee0ff' : '#7fb2ff' },
    // One flat panel colour: the app paints PANEL behind the words whenever a light part of
    // the drawing (the plate, the arrow's white edge) is too pale for the text, so any shading
    // here would show as a box around the words.
    { d: d(panel()), color: PANEL },
    { d: d(panel()), color: EDGE, strokeWidth: 1.25 },
    // The pointer.
    { d: d([[0, 24], [48, 2], [40, 34]]), color: '#1d1dfa' },
  ]
  if (withArrow) {
    paths.push(
      { d: d([[207, 73], [233, 73], [220, 88]]), color: '#2f42ff' },
      { d: d([[207, 73], [233, 73], [220, 88]]), color: '#ffffff', strokeWidth: 1.5 },
      { d: m([[212, 76], [220, 84], [228, 76]]).map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x} ${y}`).join(''), color: '#ffffff', strokeWidth: 1.5 },
    )
  }
  const slice: [number, number, number, number] = mirrored ? [TOP, POINTER_SIDE, BOTTOM, FAR_SIDE] : [TOP, FAR_SIDE, BOTTOM, POINTER_SIDE]
  return { vector: { viewBox: VB, slice, paths } }
}

function box(withArrow: boolean, mirrored: boolean): ThemeMessageRule {
  return {
    color: TEXT,
    backgroundColor: PANEL,
    paddingTop: 22,
    paddingBottom: withArrow ? 30 : 22,
    paddingLeft: mirrored ? 26 : 46,
    paddingRight: mirrored ? 46 : withArrow ? 40 : 30,
    fontFamily: ['sans'],
    fontWeight: 'bold',
    shadow: { x: 0, y: 4, blur: 12, color: '#00000066' },
    fill: drawing(withArrow, mirrored),
  }
}

// Claude's replies point from the left and carry the arrow; yours point from the right.
export const BUBBLES: ThemeStyle = {
  UserMessage: box(false, true),
  AssistantMessage: box(true, false),
  ToolUse: { color: '#cfe0ff', backgroundColor: '#0f1846', borderColor: EDGE, borderWidth: 1, radius: 4, paddingX: 8, fontFamily: ['sans'] },
}
