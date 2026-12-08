import { render } from '@testing-library/react'
import { expect, test } from 'vitest'
import type { Activity } from '../api/client'
import { ActivityIcon, TYPE_LABELS } from './ActivityIcon'

type Entry = Pick<Activity, 'type' | 'description'>

const iconFor = (entry: Entry) => {
  const { container, unmount } = render(<ActivityIcon entry={entry} />)
  const svg = container.querySelector('svg')!
  const markup = svg.outerHTML
  expect(svg).toHaveAttribute('aria-hidden', 'true')
  unmount()
  return markup
}

test('each kind of entry has its own icon', () => {
  const entries: Entry[] = [
    { type: 'call', description: 'Called Jane' },
    { type: 'email', description: 'Sent the quote' },
    { type: 'note', description: 'Prefers mornings' },
    { type: 'system', description: 'Became a customer' },
    { type: 'system', description: 'Deal created in New' },
    { type: 'system', description: 'Moved from New to Qualified' },
  ]
  const icons = entries.map(iconFor)
  expect(new Set(icons).size).toBe(entries.length)
})

test('the icon follows the type, not the words', () => {
  expect(iconFor({ type: 'call', description: 'Became a customer' })).toBe(
    iconFor({ type: 'call', description: 'Called Jane' }),
  )
  expect(iconFor({ type: 'system', description: 'Stage changed' })).toBe(
    iconFor({ type: 'system', description: 'Moved from New to Qualified' }),
  )
})

test('system entries are labelled "Update"', () => {
  expect(TYPE_LABELS).toEqual({ note: 'Note', call: 'Call', email: 'Email', system: 'Update' })
})
