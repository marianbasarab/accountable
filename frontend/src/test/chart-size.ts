import { afterAll, beforeAll } from 'vitest'

/**
 * jsdom does no layout, so every element measures 0 by 0 and Recharts draws nothing.
 * Call at the top of a test file to give elements a size, so the charts in it draw.
 */
export function giveChartsASize({ width = 800, height = 330 } = {}) {
  const sizes = { clientWidth: width, clientHeight: height }
  const originals = new Map<string, PropertyDescriptor | undefined>()
  beforeAll(() => {
    for (const [key, value] of Object.entries(sizes)) {
      originals.set(key, Object.getOwnPropertyDescriptor(HTMLElement.prototype, key))
      Object.defineProperty(HTMLElement.prototype, key, { configurable: true, get: () => value })
    }
  })
  afterAll(() => {
    for (const [key, descriptor] of originals) {
      if (descriptor) Object.defineProperty(HTMLElement.prototype, key, descriptor)
      else delete (HTMLElement.prototype as unknown as Record<string, unknown>)[key]
    }
  })
}
