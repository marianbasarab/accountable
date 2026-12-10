import type {
  Activity,
  Contact,
  ContactDetail,
  Deal,
  DeletePreview,
  Organization,
  OrganizationDetail,
} from '../api/client'

/**
 * Sample records for tests of the organizations, contacts and activities screens. The
 * organization and the deal come from the sample data; the contact and the activity were
 * added by Sam Rivera. None has been changed since it was added.
 */

const when = { created_at: '2026-03-01T09:00:00', updated_at: '2026-03-01T09:00:00' }
const fromSampleData = { ...when, created_by: null, updated_by: null }
const bySam = { ...when, created_by: 'Sam Rivera', updated_by: 'Sam Rivera' }

export const sampleOrganization = (overrides: Partial<Organization> = {}): Organization => ({
  id: 1,
  name: 'Acme Corp',
  website: 'https://acme.example',
  industry: 'Manufacturing',
  notes: null,
  contact_count: 0,
  open_deal_count: 0,
  open_pipeline: 0,
  ...fromSampleData,
  ...overrides,
})

export const sampleOrganizationDetail = (
  overrides: Partial<OrganizationDetail> = {},
): OrganizationDetail => ({
  ...sampleOrganization(),
  contacts: [],
  deals: [],
  ...overrides,
})

export const sampleContact = (overrides: Partial<Contact> = {}): Contact => ({
  id: 5,
  name: 'Jane Doe',
  email: 'jane@acme.example',
  phone: '555-0100',
  job_title: 'Buyer',
  organization_id: 1,
  organization_name: 'Acme Corp',
  status: 'lead',
  ...bySam,
  ...overrides,
})

export const sampleContactDetail = (overrides: Partial<ContactDetail> = {}): ContactDetail => ({
  ...sampleContact(),
  deals: [],
  ...overrides,
})

export const sampleDeal = (overrides: Partial<Deal> = {}): Deal => ({
  id: 9,
  name: 'Acme renewal',
  organization_id: 1,
  organization_name: 'Acme Corp',
  contact_id: 5,
  contact_name: 'Jane Doe',
  stage: 'proposal',
  value: 48500,
  probability: 50,
  expected_revenue: 24250,
  close_date: '2026-04-30',
  is_late: false,
  days_late: 0,
  position: 0,
  ...fromSampleData,
  ...overrides,
})

export const sampleActivity = (overrides: Partial<Activity> = {}): Activity => ({
  id: 1,
  type: 'call',
  description: 'Called about the quote',
  occurred_at: '2026-03-10T14:30:00',
  contact_id: 5,
  contact_name: 'Jane Doe',
  deal_id: null,
  deal_name: null,
  follow_up_date: null,
  follow_up_done: false,
  is_overdue: false,
  ...bySam,
  ...overrides,
})

export const samplePreview = (overrides: Partial<DeletePreview> = {}): DeletePreview => ({
  name: 'Jane Doe',
  activities: 0,
  contacts: 0,
  deals: 0,
  ...overrides,
})
