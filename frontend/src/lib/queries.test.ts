import { focusManager, QueryObserver, type QueryClient } from '@tanstack/react-query'
import { describe, expect, test, vi } from 'vitest'
import { ApiError } from '../api/client'
import { mockApi } from '../test/api'
import { storeSession } from '../test/render'
import { signOut, startSession } from './auth'
import { clearOnSessionEnd, makeQueryClient, refresh } from './queries'

describe('makeQueryClient', () => {
  const failingFetch = (client: QueryClient, error: Error) => {
    const queryFn = vi.fn(async () => {
      throw error
    })
    const result = client.fetchQuery({ queryKey: ['contacts', 1], queryFn, retryDelay: 0 })
    return { queryFn, result }
  }

  test('a record that no longer exists is not asked for again', async () => {
    const { queryFn, result } = failingFetch(makeQueryClient(), new ApiError(404, 'Not found'))
    await expect(result).rejects.toThrow('Not found')
    expect(queryFn).toHaveBeenCalledTimes(1)
  })

  test('an ended session is not asked for again', async () => {
    const { queryFn, result } = failingFetch(makeQueryClient(), new ApiError(401, 'Sign in'))
    await expect(result).rejects.toThrow('Sign in')
    expect(queryFn).toHaveBeenCalledTimes(1)
  })

  test('any other failure is tried once more', async () => {
    const { queryFn, result } = failingFetch(makeQueryClient(), new ApiError(0, 'Unreachable'))
    await expect(result).rejects.toThrow('Unreachable')
    expect(queryFn).toHaveBeenCalledTimes(2)
  })
})

test("decision 16: a page loads again when the window comes back into focus, to show teammates' changes", async () => {
  const queryFn = vi.fn(async () => [])
  // Stale at once, as the page is after its ten seconds.
  const options = { queryKey: ['deals'], queryFn, staleTime: 0 }
  const client = makeQueryClient()
  client.mount()
  const stop = new QueryObserver(client, options).subscribe(() => {})
  try {
    await vi.waitFor(() => expect(queryFn).toHaveBeenCalledTimes(1))
    focusManager.setFocused(false)
    focusManager.setFocused(true)
    await vi.waitFor(() => expect(queryFn).toHaveBeenCalledTimes(2))
  } finally {
    stop()
    client.unmount()
    focusManager.setFocused(undefined)
  }
})

test('AU5: signing out forgets every record loaded', async () => {
  storeSession()
  mockApi({})
  await startSession()
  const client = makeQueryClient()
  const stop = clearOnSessionEnd(client)
  client.setQueryData(['deals'], [{ id: 1 }])
  client.setQueryData(['me'], { id: 'local-sam' })
  await signOut()
  expect(client.getQueryCache().getAll()).toEqual([])
  stop()
})

describe('refresh', () => {
  const keys = {
    organizations: ['organizations'],
    organization: ['organizations', 2],
    deals: ['deals'],
    deal: ['deals', 3],
    otherDeal: ['deals', 4],
    dealTimeline: ['activities', 'deals', 3],
    otherDealTimeline: ['activities', 'deals', 4],
    contactTimeline: ['activities', 'contacts', 3],
    dashboard: ['dashboard'],
  }

  function clientWithEveryQuery() {
    const client = makeQueryClient()
    Object.values(keys).forEach((key) => client.setQueryData(key, {}))
    const refreshed = () =>
      Object.entries(keys)
        .filter(([, key]) => client.getQueryState(key)?.isInvalidated)
        .map(([name]) => name)
    return { client, refreshed }
  }

  test('DB8: after a change, every screen is refreshed', async () => {
    const { client, refreshed } = clientWithEveryQuery()
    await refresh(client)
    expect(refreshed()).toEqual(Object.keys(keys))
  })

  test('only the features named are refreshed', async () => {
    const { client, refreshed } = clientWithEveryQuery()
    await refresh(client, ['activities', 'dashboard'])
    expect(refreshed()).toEqual([
      'dealTimeline',
      'otherDealTimeline',
      'contactTimeline',
      'dashboard',
    ])
  })

  test('a record just deleted, and its timeline, are left alone', async () => {
    const { client, refreshed } = clientWithEveryQuery()
    await refresh(client, undefined, { kind: 'deals', id: 3 })
    expect(refreshed()).toEqual([
      'organizations',
      'organization',
      'deals',
      'otherDeal',
      'otherDealTimeline',
      'contactTimeline',
      'dashboard',
    ])
  })
})
