import { act, renderHook } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import indexHtml from '../../index.html?raw'
import { THEME_KEY, currentTheme, setTheme, useTheme } from './theme'

const html = document.documentElement

afterEach(() => {
  vi.restoreAllMocks()
})

/** Runs the script in index.html that sets the mode before the app loads. */
function runStartScript() {
  const script = indexHtml.match(/<script>([\s\S]*?)<\/script>/)![1]
  new Function(script)()
}

function startWith(stored: string | null) {
  if (stored !== null) localStorage.setItem(THEME_KEY, stored)
  runStartScript()
  return html.dataset.theme
}

test('index.html reads the same key as theme.ts and sets data-theme', () => {
  expect(indexHtml).toContain(`'${THEME_KEY}'`)
  expect(indexHtml).toContain('document.documentElement.dataset.theme = theme')
})

test('G10: with nothing stored the page starts light, and with dark stored it starts dark', () => {
  expect(startWith(null)).toBe('light')
  expect(startWith('dark')).toBe('dark')
})

test.each(['light', 'purple', ''])('G10: with "%s" stored the page starts light', (stored) => {
  expect(startWith(stored)).toBe('light')
})

test('G10: when storage throws the page starts light, with nothing logged', () => {
  const log = vi.spyOn(console, 'error')
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
    throw new Error('blocked')
  })
  expect(startWith(null)).toBe('light')
  expect(log).not.toHaveBeenCalled()
})

test('setTheme switches the page and saves the choice', () => {
  setTheme('dark')
  expect(html.dataset.theme).toBe('dark')
  expect(localStorage.getItem(THEME_KEY)).toBe('dark')
  setTheme('light')
  expect(html.dataset.theme).toBe('light')
  expect(localStorage.getItem(THEME_KEY)).toBe('light')
})

test('when saving fails, setTheme still switches the page and logs nothing', () => {
  const log = vi.spyOn(console, 'error')
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('blocked')
  })
  setTheme('dark')
  expect(html.dataset.theme).toBe('dark')
  expect(log).not.toHaveBeenCalled()
})

test('currentTheme reads the page, and is light when nothing is set', () => {
  expect(currentTheme()).toBe('light')
  html.dataset.theme = 'dark'
  expect(currentTheme()).toBe('dark')
  html.dataset.theme = 'purple'
  expect(currentTheme()).toBe('light')
})

test('useTheme().toggle flips the mode and re-renders with the new one', () => {
  const { result } = renderHook(() => useTheme())
  expect(result.current.theme).toBe('light')
  act(() => result.current.toggle())
  expect(result.current.theme).toBe('dark')
  expect(html.dataset.theme).toBe('dark')
  act(() => result.current.toggle())
  expect(result.current.theme).toBe('light')
})
