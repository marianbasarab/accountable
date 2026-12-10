import * as Tooltip from '@radix-ui/react-tooltip'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactElement } from 'react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { STORAGE_KEY } from '../lib/auth'

export const TEST_TOKEN = 'test-token'

/** Keep a local-mode session in storage, as signing in does, so requests carry its token. */
export function storeSession({ token = TEST_TOKEN, expiresIn = 3600 } = {}) {
  const session = { mode: 'local', access_token: token, expires_at: Date.now() / 1000 + expiresIn }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(session))
}

function Location() {
  const location = useLocation()
  return <div data-testid="location">{location.pathname}</div>
}

/** Render inside a router and a query client, with a user to drive it. Signed in, unless
 * `signedIn` is false. */
export function renderWithApp(
  ui: ReactElement,
  { path = '/', signedIn = true }: { path?: string; signedIn?: boolean } = {},
) {
  if (signedIn) storeSession()
  else localStorage.removeItem(STORAGE_KEY)
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const user = userEvent.setup()
  const result = render(
    <QueryClientProvider client={client}>
      <Tooltip.Provider delayDuration={0}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route
              path="*"
              element={
                <>
                  {ui}
                  <Location />
                </>
              }
            />
          </Routes>
        </MemoryRouter>
      </Tooltip.Provider>
    </QueryClientProvider>,
  )
  return { ...result, user, client }
}
