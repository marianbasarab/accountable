import * as Tooltip from '@radix-ui/react-tooltip'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test } from 'vitest'
import { THEME_KEY } from '../lib/theme'
import { ThemeToggle } from './ThemeToggle'

const html = document.documentElement

function renderToggle() {
  const user = userEvent.setup()
  const { container } = render(
    <Tooltip.Provider delayDuration={0}>
      <ThemeToggle />
    </Tooltip.Provider>,
  )
  const icon = () =>
    container.querySelector('.lucide-moon')
      ? 'moon'
      : container.querySelector('.lucide-sun') && 'sun'
  return { user, icon }
}

test('G9: in light mode it shows the moon, labelled "Switch to dark mode"', () => {
  const { icon } = renderToggle()
  expect(screen.getByRole('button', { name: 'Switch to dark mode' })).toBeInTheDocument()
  expect(icon()).toBe('moon')
})

test('G9: clicking it switches to dark mode, saves it, and offers light mode with the sun', async () => {
  const { user, icon } = renderToggle()
  await user.click(screen.getByRole('button', { name: 'Switch to dark mode' }))
  expect(html.dataset.theme).toBe('dark')
  expect(localStorage.getItem(THEME_KEY)).toBe('dark')
  expect(screen.getByRole('button', { name: 'Switch to light mode' })).toBeInTheDocument()
  expect(icon()).toBe('sun')
})

test('G9: Enter and Space on the focused toggle each switch the mode', async () => {
  const { user } = renderToggle()
  await user.tab()
  expect(screen.getByRole('button', { name: 'Switch to dark mode' })).toHaveFocus()
  await user.keyboard('{Enter}')
  expect(html.dataset.theme).toBe('dark')
  await user.keyboard(' ')
  expect(html.dataset.theme).toBe('light')
})

test('G10: when the page starts in dark mode, it shows the sun', () => {
  html.dataset.theme = 'dark'
  const { icon } = renderToggle()
  expect(screen.getByRole('button', { name: 'Switch to light mode' })).toBeInTheDocument()
  expect(icon()).toBe('sun')
})

test('G9: the tooltip says what the toggle does', async () => {
  const { user } = renderToggle()
  await user.tab()
  expect(await screen.findByRole('tooltip')).toHaveTextContent('Switch to dark mode')
})
