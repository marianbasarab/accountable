import css from '../styles.css?raw'

export { css }

/** The custom properties a block of `styles.css` sets, by name without the leading `--`. */
function declarations(block: string): Map<string, string> {
  const withoutComments = block.replace(/\/\*[\s\S]*?\*\//g, '')
  const found = withoutComments.matchAll(/--([a-z0-9-]+):\s*([^;]+);/g)
  return new Map([...found].map(([, name, value]) => [name, value.trim()]))
}

function block(opening: string): string {
  const start = css.indexOf(opening)
  if (start === -1) return ''
  return css.slice(start + opening.length, css.indexOf('}', start))
}

/** The light values, from `@theme`, which are the defaults. */
export const lightTokens = declarations(block('@theme {'))

/** The dark values, which redefine the same tokens. */
export const darkTokens = declarations(block("html[data-theme='dark'] {"))

/** Whether `styles.css` defines the color token in `var(--color-…)`. */
export function isDefinedColor(name: string): boolean {
  return lightTokens.has(`color-${name}`)
}
