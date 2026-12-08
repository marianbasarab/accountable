import { describe, expect, test } from 'vitest'
import { darkTokens, lightTokens } from './test/tokens'

// Checks the two modes straight from styles.css: every token has a dark value, light mode keeps
// today's values, and dark text meets the spec's contrast rules ("Colors").

/** The brand colors that fill buttons, chips' markers and charts the same way in both modes. */
const FIXED = ['sea-green', 'marigold', 'coral', 'cerulean', 'raspberry', 'midnight', 'sea-mist']
const HUES = ['sea-green', 'marigold', 'coral', 'cerulean', 'raspberry']
const STAGES = ['new', 'qualified', 'proposal', 'negotiation', 'won', 'lost']

/** Light mode as it was before dark mode, which must not change. */
const TODAY: Record<string, string> = {
  'sea-green': '#06d6a0',
  marigold: '#ffc145',
  coral: '#f78c6b',
  cerulean: '#118ab2',
  raspberry: '#ef476f',
  midnight: '#073b4c',
  'sea-mist': '#cdd8db',
  ink: '#073b4c',
  'ink-muted': '#5a7680',
  'sea-green-ink': '#047a5c',
  'marigold-ink': '#8f5f00',
  'coral-ink': '#b5482a',
  'cerulean-ink': '#0e7699',
  'raspberry-ink': '#b8183f',
  'sea-green-tint': '#dbf6ee',
  'marigold-tint': '#fff4d9',
  'coral-tint': '#fde9e2',
  'cerulean-tint': '#e0f0f6',
  'raspberry-tint': '#fde4ea',
  'raspberry-tint-hover': '#fbd3dd',
  'stage-new': '#a9bcc2',
  'stage-new-tint': '#e7edef',
  'stage-new-ink': '#3f5a63',
  'stage-qualified': '#118ab2',
  'stage-qualified-tint': '#e0f0f6',
  'stage-qualified-ink': '#0e7699',
  'stage-proposal': '#ffc145',
  'stage-proposal-tint': '#fff4d9',
  'stage-proposal-ink': '#8f5f00',
  'stage-negotiation': '#f78c6b',
  'stage-negotiation-tint': '#fde9e2',
  'stage-negotiation-ink': '#b5482a',
  'stage-won': '#06d6a0',
  'stage-won-tint': '#dbf6ee',
  'stage-won-ink': '#047a5c',
  'stage-lost': '#5a7680',
  'stage-lost-tint': '#eaeeef',
  'stage-lost-ink': '#5a7680',
  page: '#f0f4f5',
  panel: '#ffffff',
  raised: '#ffffff',
  field: '#ffffff',
  picker: '#ffffff',
  well: '#f0f4f5',
  ghost: '#e6edef',
  'ghost-hover': '#dce5e8',
  'row-hover': '#f5f8f9',
  divider: '#e3eaec',
  faint: '#edf2f3',
  'icon-bg': '#eef3f4',
  'input-line': '#d6e0e3',
  'checkbox-line': '#9fb3ba',
  'chart-cursor': '#cdd8db',
  overlay: 'color-mix(in oklab, var(--color-midnight) 30%, transparent)',
  focus: '#118ab2',
}

const colorNames = (tokens: Map<string, string>) =>
  [...tokens.keys()].filter((name) => name.startsWith('color-')).map((name) => name.slice(6))

function light(name: string): string {
  return lightTokens.get(`color-${name}`)!
}

function dark(name: string): string {
  return darkTokens.get(`color-${name}`) ?? light(name)
}

/** WCAG relative luminance of a `#rrggbb` color. */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const channel = parseInt(hex.slice(i, i + 2), 16) / 255
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(a: string, b: string): number {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (high + 0.05) / (low + 0.05)
}

test('the contrast function matches known WCAG ratios', () => {
  expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5)
  expect(contrast('#777777', '#ffffff')).toBeCloseTo(4.48, 2)
})

describe('tokens', () => {
  test('every token that changes with the mode has a dark value', () => {
    const modeDependent = [...lightTokens.keys()].filter(
      (name) =>
        name.startsWith('shadow-') || (name.startsWith('color-') && !FIXED.includes(name.slice(6))),
    )
    expect([...darkTokens.keys()].sort()).toEqual(modeDependent.sort())
  })

  test('light mode keeps the values it had before dark mode', () => {
    const lightColors = Object.fromEntries(
      colorNames(lightTokens).map((name) => [name, light(name)]),
    )
    expect(lightColors).toEqual(TODAY)
  })

  test('light shadows keep their Midnight color, and dark shadows are black', () => {
    for (const shadow of ['panel', 'card', 'lifted', 'tile']) {
      const value = lightTokens.get(`shadow-${shadow}`)!
      expect(value).toMatch(/^[^#]*rgba\(7, 59, 76, [\d.]+\)/)
      expect(darkTokens.get(`shadow-${shadow}`)).toBe(value.replaceAll('7, 59, 76', '0, 0, 0'))
    }
  })

  test('dark mode uses the spec colors', () => {
    expect({
      page: dark('page'),
      panel: dark('panel'),
      raised: dark('raised'),
      well: dark('well'),
      ink: dark('ink'),
      'ink-muted': dark('ink-muted'),
      divider: dark('divider'),
      'stage-new': dark('stage-new'),
      'stage-lost': dark('stage-lost'),
      'stage-lost-ink': dark('stage-lost-ink'),
    }).toEqual({
      page: '#04232e',
      panel: '#000000',
      raised: '#0b2e3a',
      well: '#0b222a',
      ink: '#cdd8db',
      'ink-muted': '#8ba3ab',
      divider: '#17323c',
      'stage-new': '#cdd8db',
      'stage-lost': '#6b8790',
      'stage-lost-ink': '#9aafb6',
    })
  })
})

describe('contrast in dark mode', () => {
  const surfaces = ['page', 'panel', 'raised', 'picker', 'well', 'field', 'ghost']

  test.each(['ink', 'ink-muted'])('%s is at least 4.5:1 on every surface', (ink) => {
    for (const surface of surfaces) {
      expect(contrast(dark(ink), dark(surface)), `${ink} on ${surface}`).toBeGreaterThanOrEqual(4.5)
    }
  })

  const shades = [
    ...HUES.map((hue) => [`${hue}-ink`, `${hue}-tint`]),
    ...STAGES.map((stage) => [`stage-${stage}-ink`, `stage-${stage}-tint`]),
  ]

  test.each(shades)('%s is at least 4.5:1 on panels and raised surfaces', (ink) => {
    for (const surface of ['panel', 'raised', 'well']) {
      expect(contrast(dark(ink), dark(surface)), `${ink} on ${surface}`).toBeGreaterThanOrEqual(4.5)
    }
  })

  test.each(shades)('%s is at least 7:1 on %s', (ink, tint) => {
    expect(contrast(dark(ink), dark(tint))).toBeGreaterThanOrEqual(7)
  })

  test('each hue tint is the color at 16% over black', () => {
    for (const hue of HUES) {
      const expected = [1, 3, 5].map((i) =>
        Math.round(parseInt(light(hue).slice(i, i + 2), 16) * 0.16),
      )
      const tint = [1, 3, 5].map((i) => parseInt(dark(`${hue}-tint`).slice(i, i + 2), 16))
      expect(tint, hue).toEqual(expected)
    }
  })
})

describe('solid fills, the same in both modes (decision 9)', () => {
  test('white on Cerulean is 3.96:1 and on Raspberry 3.62:1', () => {
    expect(contrast('#ffffff', light('cerulean'))).toBeCloseTo(3.96, 2)
    expect(contrast('#ffffff', light('raspberry'))).toBeCloseTo(3.62, 2)
  })

  test('Midnight on Sea Green is at least 4.5:1', () => {
    expect(contrast(light('midnight'), light('sea-green'))).toBeGreaterThanOrEqual(4.5)
  })
})

test.each([
  ['light', light],
  ['dark', dark],
])(
  'the focus outline is at least 3:1 on the page, panels and raised surfaces in %s mode',
  (_, mode) => {
    for (const surface of ['page', 'panel', 'raised']) {
      expect(contrast(mode('focus'), mode(surface)), surface).toBeGreaterThanOrEqual(3)
    }
  },
)
