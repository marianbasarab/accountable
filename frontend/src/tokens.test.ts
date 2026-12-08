import { expect, test } from 'vitest'
import { isDefinedColor } from './test/tokens'

// Colors live in one place, styles.css, so both modes come from its tokens. This guard reads the
// app's source and fails on any color written anywhere else.

const sources = import.meta.glob<string>(
  ['./**/*.{ts,tsx}', '!./**/*.test.{ts,tsx}', '!./test/**', '!./**/*.d.ts'],
  { query: '?raw', import: 'default', eager: true },
)

function findAll(pattern: RegExp): string[] {
  return Object.entries(sources).flatMap(([file, text]) =>
    [...text.matchAll(pattern)].map((match) => `${file}: ${match[0]}`),
  )
}

test('the guard reads the app source', () => {
  expect(Object.keys(sources)).toContain('./lib/stages.ts')
  expect(Object.keys(sources).length).toBeGreaterThan(40)
})

test.each([
  ['hex colors', /(?<![\w&])#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b/gi],
  ['rgb() or rgba() colors', /\brgba?\(/g],
  ['white or black surfaces', /\b(?:bg|fill|stroke|border)-(?:white|black)\b/g],
  ['arbitrary color classes', /\b[a-z-]+-\[(?:#|rgb|hsl|oklch|color-mix)[^\]]*\]/g],
  ["uses of Tailwind's dark: variant", /(?<![\w-])dark:/g],
])('no %s outside styles.css', (_, pattern) => {
  expect(findAll(pattern)).toEqual([])
})

test('every var(--color-…) names a token that styles.css defines', () => {
  const references = findAll(/var\(--color-([a-z0-9-]+)\)/g)
  expect(references.length).toBeGreaterThan(20)
  const unknown = references.filter((found) => {
    const name = found.match(/--color-([a-z0-9-]+)/)![1]
    return !isDefinedColor(name)
  })
  expect(unknown).toEqual([])
})
