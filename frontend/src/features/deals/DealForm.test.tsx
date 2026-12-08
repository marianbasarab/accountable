import { screen, waitFor } from '@testing-library/react'
import { describe, expect, test, vi } from 'vitest'
import { renderWithApp } from '../../test/render'
import { DealForm } from './DealForm'

const organizations = [
  { id: 1, name: 'Acme Corp' },
  { id: 2, name: 'Beta Ltd' },
]
const contacts = [
  { id: 10, name: 'Ann Lee', organization_id: 1, organization_name: 'Acme Corp' },
  { id: 11, name: 'Bob Ray', organization_id: 2, organization_name: 'Beta Ltd' },
]

function setup(props: Partial<Parameters<typeof DealForm>[0]> = {}) {
  const onSubmit = vi.fn(async () => {})
  const utils = renderWithApp(
    <DealForm
      organizations={organizations}
      contacts={contacts}
      onSubmit={onSubmit}
      onCancel={() => {}}
      {...props}
    />,
  )
  return { ...utils, onSubmit }
}

describe('DealForm', () => {
  test('DL2: required fields show their errors, organization required', async () => {
    const { user, onSubmit } = setup()
    await user.click(screen.getByRole('button', { name: 'Save deal' }))
    expect(await screen.findByText('Name is required')).toBeInTheDocument()
    expect(screen.getByText('Organization is required')).toBeInTheDocument()
    expect(screen.getByText('Enter a whole number of dollars, 0 or more')).toBeInTheDocument()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  test('DL2: saves with an organization and no main contact', async () => {
    const { user, onSubmit } = setup()
    await user.type(screen.getByLabelText('Name'), 'New kiosks')
    await user.click(screen.getByRole('combobox', { name: 'Organization' }))
    await user.click(await screen.findByRole('option', { name: /Beta Ltd/ }))
    await user.type(screen.getByLabelText('Value in dollars'), '12500')
    await user.click(screen.getByRole('button', { name: 'Save deal' }))
    await waitFor(() => expect(onSubmit).toHaveBeenCalled())
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'New kiosks',
        organization_id: 2,
        contact_id: null,
        stage: 'new',
        value: 12500,
        probability: 10,
      }),
    )
  })

  test('DL2: value and probability are checked', async () => {
    const { user } = setup()
    await user.type(screen.getByLabelText('Value in dollars'), '-5')
    const probability = screen.getByLabelText('Probability (%)')
    await user.clear(probability)
    await user.type(probability, '120')
    await user.click(screen.getByRole('button', { name: 'Save deal' }))
    expect(
      await screen.findByText('Enter a whole number of dollars, 0 or more'),
    ).toBeInTheDocument()
    expect(screen.getByText('Enter a number from 0 to 100')).toBeInTheDocument()
  })

  test('DL2: the value is capped at $1,000,000,000, as the API is', async () => {
    const { user } = setup()
    await user.type(screen.getByLabelText('Value in dollars'), '1000000001')
    await user.click(screen.getByRole('button', { name: 'Save deal' }))
    expect(await screen.findByText('Enter a value up to $1,000,000,000')).toBeInTheDocument()
  })

  test('DL3: choosing a stage fills its probability, which can then be changed', async () => {
    const { user } = setup()
    const probability = screen.getByLabelText('Probability (%)')
    expect(probability).toHaveValue('10')
    await user.selectOptions(screen.getByLabelText('Stage'), 'negotiation')
    expect(probability).toHaveValue('75')
    await user.clear(probability)
    await user.type(probability, '60')
    expect(probability).toHaveValue('60')
    await user.selectOptions(screen.getByLabelText('Stage'), 'won')
    expect(probability).toHaveValue('100')
  })

  test('P7: starts at a given stage', () => {
    setup({ stage: 'proposal' })
    expect(screen.getByLabelText('Stage')).toHaveValue('proposal')
    expect(screen.getByLabelText('Probability (%)')).toHaveValue('50')
  })

  test('edit fills in the deal', () => {
    setup({
      deal: {
        id: 4,
        name: 'Renewal',
        organization_id: 1,
        organization_name: 'Acme Corp',
        contact_id: 10,
        contact_name: 'Ann Lee',
        stage: 'qualified',
        value: 9000,
        probability: 30,
        expected_revenue: 2700,
        close_date: '2026-05-01',
        position: 0,
        is_late: false,
        days_late: 0,
        created_at: '2026-01-01T00:00:00',
        updated_at: '2026-01-01T00:00:00',
      },
    })
    expect(screen.getByLabelText('Name')).toHaveValue('Renewal')
    expect(screen.getByRole('combobox', { name: 'Organization' })).toHaveTextContent('Acme Corp')
    expect(screen.getByRole('combobox', { name: /Main contact/ })).toHaveTextContent('Ann Lee')
    expect(screen.getByLabelText('Probability (%)')).toHaveValue('30')
    expect(screen.getByLabelText('Close date')).toHaveValue('2026-05-01')
  })
})
