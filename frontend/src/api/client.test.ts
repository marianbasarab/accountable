import { act, renderHook, waitFor } from '@testing-library/react'
import { describe, expect, test, vi } from 'vitest'
import { STORAGE_KEY, useSession } from '../lib/auth'
import { mockApi } from '../test/api'
import { storeSession } from '../test/render'
import { api, ApiError, isNotFound } from './client'

const sentHeaders = (call = 0) => vi.mocked(fetch).mock.calls[call][1]?.headers

describe('api', () => {
  test('reads the JSON the server sends back', async () => {
    const calls = mockApi({ 'GET /contacts': { body: [{ id: 1, name: 'Jane Doe' }] } })
    await expect(api.get('/contacts')).resolves.toEqual([{ id: 1, name: 'Jane Doe' }])
    expect(calls).toEqual([{ method: 'GET', path: '/contacts', body: undefined }])
  })

  test('sends changes as JSON', async () => {
    const calls = mockApi({
      'POST /deals': { status: 201, body: { id: 4 } },
      'PATCH /deals/4': { body: { id: 4 } },
    })
    await api.post('/deals', { name: 'Acme renewal' })
    await api.patch('/deals/4', { stage: 'won' })
    expect(calls.map(({ method, path, body }) => [method, path, body])).toEqual([
      ['POST', '/deals', { name: 'Acme renewal' }],
      ['PATCH', '/deals/4', { stage: 'won' }],
    ])
    const [, init] = vi.mocked(fetch).mock.calls[0]
    expect(init?.headers).toEqual({ 'Content-Type': 'application/json' })
  })

  test('a delete with no content resolves to nothing', async () => {
    mockApi({ 'DELETE /deals/4': { status: 204 } })
    await expect(api.delete('/deals/4')).resolves.toBeUndefined()
  })

  test("an error carries the server's message and status", async () => {
    mockApi({ 'POST /contacts': { status: 422, body: { detail: 'That email is taken' } } })
    const error = await api.post('/contacts', {}).catch((reason: unknown) => reason)
    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 422, message: 'That email is taken' })
  })

  test('an error without a plain message says what the server answered', async () => {
    mockApi({
      'POST /contacts': { status: 422, body: { detail: [{ msg: 'Field required' }] } },
      'GET /dashboard': { status: 500 },
    })
    await expect(api.post('/contacts', {})).rejects.toThrow('The server answered 422')
    await expect(api.get('/dashboard')).rejects.toThrow('The server answered 500')
  })

  test("says so when the server can't be reached", async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    await expect(api.get('/contacts')).rejects.toMatchObject({
      status: 0,
      message: "Couldn't reach the server",
    })
  })
})

test('isNotFound is true only for a 404 from the API', () => {
  expect(isNotFound(new ApiError(404, 'Contact not found'))).toBe(true)
  expect(isNotFound(new ApiError(500, 'Broken'))).toBe(false)
  expect(isNotFound(new Error('Contact not found'))).toBe(false)
  expect(isNotFound(undefined)).toBe(false)
})

describe('signed in', () => {
  test('every request sends the token', async () => {
    storeSession({ token: 'abc' })
    mockApi({ 'GET /contacts': { body: [] }, 'POST /contacts': { status: 201, body: {} } })
    await api.get('/contacts')
    await api.post('/contacts', { name: 'Jane Doe' })
    expect(sentHeaders(0)).toEqual({ Authorization: 'Bearer abc' })
    expect(sentHeaders(1)).toEqual({
      Authorization: 'Bearer abc',
      'Content-Type': 'application/json',
    })
  })

  test('signed out, no token is sent', async () => {
    mockApi({ 'GET /contacts': { body: [] } })
    await api.get('/contacts')
    expect(sentHeaders()).toEqual({})
  })

  test('AU4: a 401 ends the session, saying it has ended', async () => {
    storeSession()
    mockApi({ 'GET /deals': { status: 401, body: { detail: 'Sign in to continue.' } } })
    const session = renderHook(() => useSession()).result
    await waitFor(() => expect(session.current).toMatchObject({ status: 'signed-in' }))
    const error = await act(() => api.get('/deals').catch((reason: unknown) => reason))
    expect(error).toMatchObject({ status: 401, message: 'Sign in to continue.' })
    expect(session.current).toEqual({ status: 'signed-out', mode: 'local', reason: 'ended' })
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
  })

  test('other errors leave the session alone', async () => {
    storeSession()
    mockApi({ 'GET /deals': { status: 500 } })
    const session = renderHook(() => useSession()).result
    await waitFor(() => expect(session.current).toMatchObject({ status: 'signed-in' }))
    await act(() => api.get('/deals').catch(() => undefined))
    expect(session.current).toEqual({ status: 'signed-in', mode: 'local' })
  })
})
