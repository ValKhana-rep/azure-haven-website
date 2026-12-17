// Generated SVG scenes for Azure Haven (DESIGN.md section 5, "Generated SVG art"). Build-time only (Node).
// Same engraved sea-chart line as the spot drawings in chart.mjs: hairline strokes, a light solid fill, a few
// hatch marks. No colour is written here: strokes take currentColor and the fill is a class, coloured in CSS
// from the tokens in 00-tokens.css. Decorative unless `label` is given (then it is an image with that name).
//
// Exports
//   scene(name, { label, cls })   the drawing as inline SVG, aria-hidden unless labelled
//   SCENES                        the names scene() knows
import { raw, esc } from './helpers.mjs'

const SCENE_ART = {
  // Sunrise Catamaran: two hulls on a deck line, a mast with its sails, the sun on the horizon at first light,
  // and the sea under them. Drawn only from the copy: a boat leaves at first light for the reef.
  'catamaran-dawn': `<path d="M4 70H116"/>
<path class="spot__solid" d="M74 70A14 14 0 0 1 102 70Z"/><path d="M74 70A14 14 0 0 1 102 70"/>
<path d="M88 50V46M74 55L71 52M102 55L105 52M68 66H64M110 66H114"/>
<path d="M46 32V72"/><path class="spot__solid" d="M48 34L48 70L68 70Z"/><path d="M44 40L44 70L26 70Z"/>
<path d="M22 72H96"/>
<path class="spot__solid" d="M26 76H54L48 82H32Z"/><path class="spot__solid" d="M62 76H92L86 82H68Z"/>
<path d="M4 92C12 88 20 96 28 92S44 88 52 92S68 96 76 92S92 88 100 92S112 96 116 92"/>
<path d="M14 102C22 98 30 106 38 102S54 98 62 102S78 106 86 102S102 98 110 102"/>
<path class="spot__hatch" d="M84 92h10M88 98h7M30 86h4M70 86h4"/>`,
}

export const SCENES = Object.keys(SCENE_ART)

/** An engraved scene. Decorative (aria-hidden) unless `label` is given, which makes it an image with that name. */
export function scene(name, { label = '', cls = '' } = {}) {
  const art = SCENE_ART[name]
  if (!art) throw new Error(`scene(): no drawing called "${name}". Known: ${SCENES.join(', ')}`)
  const a11y = label ? `role="img" aria-label="${esc(label)}"` : 'aria-hidden="true"'
  return raw(`<svg class="spot spot--${name} ${esc(cls)}" viewBox="0 0 120 120" ${a11y} focusable="false">${art}</svg>`)
}
