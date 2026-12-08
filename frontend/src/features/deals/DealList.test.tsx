import { screen, within } from '@testing-library/react'
import { expect, test } from 'vitest'
import { sampleDeal } from '../../test/records-deals'
import { renderWithApp } from '../../test/render'
import { DealList } from './DealList'

test('each deal links to its page with its value and stage, a late one with its chip', () => {
  renderWithApp(
    <DealList
      deals={[
        sampleDeal({ id: 1, name: 'Acme renewal', value: 48_500, stage: 'proposal' }),
        sampleDeal({ id: 2, name: 'Kiosks', stage: 'qualified', is_late: true, days_late: 3 }),
      ]}
    />,
  )
  const [renewal, kiosks] = screen.getAllByRole('listitem')
  expect(within(renewal).getByRole('link', { name: 'Acme renewal' })).toHaveAttribute(
    'href',
    '/deals/1',
  )
  expect(renewal).toHaveTextContent('$48,500')
  expect(renewal).toHaveTextContent('Proposal')
  expect(within(renewal).queryByText('Late')).not.toBeInTheDocument()
  expect(within(kiosks).getByText('Late')).toBeInTheDocument()
  expect(kiosks).toHaveTextContent('Qualified')
})

test('no deals says so', () => {
  renderWithApp(<DealList deals={[]} />)
  expect(screen.getByText('No deals yet.')).toBeInTheDocument()
})

test('no deals says so in the words the page gives', () => {
  renderWithApp(<DealList deals={[]} empty="No deals as main contact." />)
  expect(screen.getByText('No deals as main contact.')).toBeInTheDocument()
})
