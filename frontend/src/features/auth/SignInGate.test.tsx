import { useQuery } from '@tanstack/react-query'
import { screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import { Route, Routes } from 'react-router'
import { api } from '../../api/client'
import { ME, mockApi } from '../../test/api'
import { renderWithApp } from '../../test/render'
import { SignInGate } from './SignInGate'

function DealPage() {
  const deal = useQuery({
    queryKey: ['deals', 3],
    queryFn: () => api.get<{ name: string }>('/deals/3'),
  })
  return <h1>{deal.data?.name ?? 'Loading deal'}</h1>
}

const gatedApp = (
  <SignInGate>
    <Routes>
      <Route path="/deals/:id" element={<DealPage />} />
    </Routes>
  </SignInGate>
)

const signInAnswer = {
  body: { access_token: 'abc', expires_at: Date.now() / 1000 + 3600, user: ME },
}

async function signInAsSam(user: ReturnType<typeof renderWithApp>['user']) {
  await user.type(screen.getByLabelText('Email'), 'sam@accountable.test')
  await user.type(screen.getByLabelText('Password'), 'local-only')
  await user.click(screen.getByRole('button', { name: 'Sign in' }))
}

test('AU1: signed out, a deep link shows the sign-in screen and keeps the address', async () => {
  mockApi({
    'POST /local/sign-in': signInAnswer,
    'GET /deals/3': { body: { name: 'Acme renewal' } },
  })
  const { user } = renderWithApp(gatedApp, { path: '/deals/3', signedIn: false })
  expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
  expect(screen.getByText(/Local mode/)).toBeInTheDocument()
  expect(screen.getByTestId('location')).toHaveTextContent('/deals/3')
  await signInAsSam(user)
  expect(await screen.findByRole('heading', { name: 'Acme renewal' })).toBeInTheDocument()
  expect(screen.getByTestId('location')).toHaveTextContent('/deals/3')
})

test('signed in, the page opens', async () => {
  mockApi({ 'GET /deals/3': { body: { name: 'Acme renewal' } } })
  renderWithApp(gatedApp, { path: '/deals/3' })
  expect(await screen.findByRole('heading', { name: 'Acme renewal' })).toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'Sign in' })).not.toBeInTheDocument()
})

test('AU4: a 401 during use brings the screen back, and signing in opens the same page', async () => {
  let refused = false
  mockApi({
    'POST /local/sign-in': signInAnswer,
    'GET /deals/3': () => {
      if (refused) return { body: { name: 'Acme renewal' } }
      refused = true
      return { status: 401, body: { detail: 'Sign in to continue.' } }
    },
  })
  const { user } = renderWithApp(gatedApp, { path: '/deals/3' })
  expect(await screen.findByRole('status')).toHaveTextContent(
    'Your session has ended. Sign in again.',
  )
  await signInAsSam(user)
  expect(await screen.findByRole('heading', { name: 'Acme renewal' })).toBeInTheDocument()
  expect(screen.getByTestId('location')).toHaveTextContent('/deals/3')
})
