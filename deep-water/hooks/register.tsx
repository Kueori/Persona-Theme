import type { EngineInterface, Register, ThemeSetArgs } from 'claude-code'

import { BUBBLES } from './bubbles'
import { makeColors } from './make-colors.js'
import { buildScene, LIMIT, prepareCharacter, SCENE } from './scene'

const { theme, problems } = makeColors({
  label: 'Deep water',
  only: 'dark',
  roles: { accent: '#2fd0f0', danger: '#f0646e', success: '#4fd6a0', warning: '#f0b43c', pro: '#a68cff' },
  dark: {
    gray: {
      anchors: {
        'surface-0': '#05143c',
        'surface-1': '#081b4b',
        'surface-2': '#0b2259',
        'surface-3': '#0e2963',
        'text-primary': '#eaf6ff',
        'text-secondary': '#c2dcf2',
        'text-muted': '#9cbcdc',
      },
    },
  },
})

export { BUBBLES } from './bubbles'

const BASE_LOOK: ThemeSetArgs = {
  colors: theme,
  overrideColorScheme: 'dark',
  backdrop: { scene: 'deep-water', glass: { blur: 18, tint: '#05143c', opacity: 0.55 } },
}

export const LOOK: ThemeSetArgs = { ...BASE_LOOK, style: BUBBLES }

// Showcase mode: the panels go nearly clear so the background shows through for a recording.
export const SHOWCASE_LOOK: ThemeSetArgs = {
  ...LOOK,
  backdrop: { scene: 'deep-water', glass: { blur: 0, tint: '#05143c', opacity: 0.12 } },
}

let showcase = false
let surface = ''

export const PROBLEMS = problems

let scene = SCENE

// Reads character.svg from the mod folder, if there is one. Returns a line saying what happened.
async function loadCharacter($: EngineInterface): Promise<string> {
  const path = `${$.plugin.root}/character.svg`

  if (!(await $.fs.exists(path))) {
    scene = SCENE
    return `No character.svg in ${$.plugin.root}, so the water shows alone.`
  }
  const prepared = prepareCharacter(await $.fs.read(path))

  if ('problem' in prepared) {
    scene = SCENE
    return prepared.problem
  }
  const built = buildScene(prepared.svg)

  if (built.length >= LIMIT) {
    scene = SCENE
    return `character.svg is too detailed: the scene comes to ${built.length} characters and the limit is ${LIMIT - SCENE.length} for the drawing. Simplify it (fewer colours or smoother paths in the trace) and run /water-reload.`
  }
  scene = built
  return 'Character loaded.'
}

// A page that plays the background alone, filling the browser window.
export function previewPage(svg: string): string {
  return (
    '<!doctype html><html><head><meta charset="utf-8"><title>Deep water</title>' +
    '<style>html,body{margin:0;height:100%;background:#0003ad;overflow:hidden}svg{display:block;width:100vw;height:100vh}</style>' +
    `</head><body>${svg}</body></html>`
  )
}

async function applyLook($: EngineInterface): Promise<void> {
  const look = showcase ? SHOWCASE_LOOK : LOOK
  let set

  try {
    set = await $.theme.set(look)
  } catch (error) {
    $.ui.log(String(error))
    const { style: _style, ...plain } = look
    set = await $.theme.set(plain)
  }

  if (!set.isDrawn) {
    // Until a desktop or mobile client attaches, a terminal session can't draw the theme,
    // so log the reason instead of pinning it in the status line.
    if (surface === 'terminal') {
      $.ui.log(set.reason)
    } else {
      $.ui.status(set.reason)
    }
  }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    surface = e.surface
    const unpainted = problems.find(line => line.startsWith("Desktop won't paint"))

    if (unpainted !== undefined) {
      $.ui.toast(unpainted)
    }
    const note = await loadCharacter($)

    if (note !== 'Character loaded.' && !note.startsWith('No character.svg')) {
      $.ui.toast(note)
    }
    await $.command.register({
      name: 'water-reload',
      description: 'Reload character.svg into the deep-water background',
    })
    await $.command.register({
      name: 'water-showcase',
      description: 'Turn the panels nearly clear to show off the deep-water background, or back',
    })
    await $.command.register({
      name: 'water-preview',
      description: 'Save the deep-water background as a page to open full-screen in a browser',
    })
    await applyLook($)

    return next(e)
  })

  on('command.run', { command: 'water-reload' }, async $ => {
    const note = await loadCharacter($)
    await applyLook($)

    return { text: note }
  })

  on('command.run', { command: 'water-showcase' }, async $ => {
    showcase = !showcase
    await applyLook($)

    return {
      text: showcase
        ? 'Showcase on: the panels are nearly clear. Run /water-showcase again to go back.'
        : 'Showcase off: the panels are frosted again.',
    }
  })

  on('command.run', { command: 'water-preview' }, async $ => {
    const path = `${$.plugin.root}/preview.html`
    await $.fs.write(path, previewPage(scene))

    return { text: `Saved ${path}. Open it in a browser and press F11 for full screen.` }
  })

  on('ui.render', { component: 'Backdrop' }, ($, e, next) => {
    if ((e.surface !== 'desktop' && e.surface !== 'mobile') || e.props.scene !== 'deep-water') {
      return next(e)
    }

    const { Svg } = $.ui.resolve(e)

    return <Svg source={scene} alt="Deep blue water with a shimmering surface, light rays and drifting bubbles" />
  })
}
