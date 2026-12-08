import { screen, within } from '@testing-library/react'
import { expect, test } from 'vitest'
import { renderWithApp } from '../test/render'
import { TopBar } from './TopBar'

const sections = () => within(screen.getByRole('navigation', { name: 'Sections' }))
const openSection = () =>
  sections()
    .getAllByRole('link')
    .filter((link) => link.getAttribute('aria-current') === 'page')
    .map((link) => link.textContent)

test('G1: the top bar links to the five sections', () => {
  renderWithApp(<TopBar />)
  expect(
    sections()
      .getAllByRole('link')
      .map((link) => [link.textContent, link.getAttribute('href')]),
  ).toEqual([
    ['Dashboard', '/'],
    ['Organizations', '/organizations'],
    ['Contacts', '/contacts'],
    ['Deals', '/deals'],
    ['Pipeline', '/pipeline'],
  ])
  expect(screen.getByRole('link', { name: 'Accountable, go to the dashboard' })).toHaveAttribute(
    'href',
    '/',
  )
})

test('G1: the open section is shown, including on a record page', async () => {
  const { user } = renderWithApp(<TopBar />)
  expect(openSection()).toEqual(['Dashboard'])
  await user.click(sections().getByRole('link', { name: 'Contacts' }))
  expect(openSection()).toEqual(['Contacts'])
})

test('G1: a record page marks its section open, not the dashboard', () => {
  renderWithApp(<TopBar />, { path: '/deals/12' })
  expect(openSection()).toEqual(['Deals'])
})

test('G8: the top bar has "Add deal"', () => {
  renderWithApp(<TopBar />)
  expect(screen.getByRole('button', { name: 'Add deal' })).toBeEnabled()
})
