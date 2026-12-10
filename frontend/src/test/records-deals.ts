import type { Activity, Dashboard, Deal } from '../api/client'

/** A sample deal for tests: an open deal at New, not late, with a main contact, added by Sam Rivera. */
export function sampleDeal(overrides: Partial<Deal> = {}): Deal {
  return {
    id: 1,
    name: 'Acme renewal',
    organization_id: 5,
    organization_name: 'Acme Corp',
    contact_id: 7,
    contact_name: 'Grace Okafor',
    stage: 'new',
    value: 10_000,
    probability: 10,
    expected_revenue: 1_000,
    close_date: '2026-07-01',
    position: 0,
    is_late: false,
    days_late: 0,
    created_at: '2026-01-01T09:00:00',
    updated_at: '2026-01-01T09:00:00',
    created_by: 'Sam Rivera',
    updated_by: 'Sam Rivera',
    ...overrides,
  }
}

/** A sample timeline entry for tests: a call logged on a contact, with no follow-up, from the sample data. */
export function sampleActivity(overrides: Partial<Activity> = {}): Activity {
  return {
    id: 1,
    type: 'call',
    description: 'Discussed pricing',
    occurred_at: '2026-06-10T14:30:00',
    contact_id: 7,
    contact_name: 'Grace Okafor',
    deal_id: null,
    deal_name: null,
    follow_up_date: null,
    follow_up_done: false,
    is_overdue: false,
    created_at: '2026-06-10T14:30:00',
    updated_at: '2026-06-10T14:30:00',
    created_by: null,
    updated_by: null,
    ...overrides,
  }
}

const MONTHS = [
  '2025-07',
  '2025-08',
  '2025-09',
  '2025-10',
  '2025-11',
  '2025-12',
  '2026-01',
  '2026-02',
  '2026-03',
  '2026-04',
  '2026-05',
  '2026-06',
]

/** A sample dashboard for tests, with today on Monday, June 15, 2026. */
export function sampleDashboard(overrides: Partial<Dashboard> = {}): Dashboard {
  return {
    today: '2026-06-15',
    figures: {
      open_pipeline: 746_800,
      open_deal_count: 25,
      expected_revenue: 251_340,
      won_value: 1_234_500,
      won_count: 18,
      lost_count: 6,
      win_rate: 75,
    },
    months: MONTHS.map((month, i) => ({ month, won_value: (i + 1) * 10_000, won_count: i % 3 })),
    stages: [
      { stage: 'new', value: 200_000, count: 9 },
      { stage: 'qualified', value: 246_800, count: 7 },
      { stage: 'proposal', value: 180_000, count: 5 },
      { stage: 'negotiation', value: 120_000, count: 4 },
    ],
    funnel: [
      { stage: 'new', value: 1_981_300, share: 100 },
      { stage: 'qualified', value: 1_781_300, share: 90 },
      { stage: 'proposal', value: 1_534_500, share: 77 },
      { stage: 'negotiation', value: 1_354_500, share: 68 },
      { stage: 'won', value: 1_234_500, share: 62 },
    ],
    follow_ups: [],
    recent: [],
    ...overrides,
  }
}
