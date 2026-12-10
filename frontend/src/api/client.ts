import { accessToken, endSession } from '../lib/auth'
import type { components } from './schema'

type Schemas = components['schemas']

export type Organization = Schemas['Organization']
export type OrganizationDetail = Schemas['OrganizationDetail']
export type OrganizationCreate = Schemas['OrganizationCreate']
export type OrganizationUpdate = Schemas['OrganizationUpdate']
export type Contact = Schemas['Contact']
export type ContactDetail = Schemas['ContactDetail']
export type ContactCreate = Schemas['ContactCreate']
export type ContactUpdate = Schemas['ContactUpdate']
export type ContactStatus = Contact['status']
export type Deal = Schemas['Deal']
export type DealCreate = Schemas['DealCreate']
export type DealUpdate = Schemas['DealUpdate']
export type DealMove = Schemas['DealMove']
export type Stage = Deal['stage']
export type Activity = Schemas['Activity']
export type ActivityType = Activity['type']
export type ActivityCreate = Schemas['ActivityCreate']
export type ActivityUpdate = Schemas['ActivityUpdate']
export type DeletePreview = Schemas['DeletePreview']
export type Dashboard = Schemas['Dashboard']
/** The person signed in (`GET /api/me`). */
export type Me = Schemas['Person']

/** An error from the API, with the message from its `{"detail": ...}` body. */
export class ApiError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

export function isNotFound(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404
}

async function headersFor(body: unknown): Promise<Record<string, string>> {
  const headers: Record<string, string> = {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  const token = await accessToken()
  if (token) headers.Authorization = `Bearer ${token}`
  return headers
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const headers = await headersFor(body)
  let response: Response
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new ApiError(0, "Couldn't reach the server")
  }
  // The token was refused, so the session is over (AU4).
  if (response.status === 401) void endSession('ended')
  if (!response.ok) {
    let message = `The server answered ${response.status}`
    try {
      const data = (await response.json()) as { detail?: unknown }
      if (typeof data.detail === 'string') message = data.detail
    } catch {
      // keep the plain message
    }
    throw new ApiError(response.status, message)
  }
  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, body),
  patch: <T>(path: string, body: unknown) => request<T>('PATCH', path, body),
  delete: (path: string) => request<void>('DELETE', path),
}
