import { describe, expect, test, vi } from 'vitest'
import { mockApi } from '../test/api'
import { api, ApiError, isNotFound } from './client'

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
