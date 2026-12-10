import { parseISO } from 'date-fns'
import { formatDate } from '../lib/format'

/** The four fields every organization, contact, deal and activity carries (AU8). */
export type Stamped = {
  created_at: string
  updated_at: string
  created_by: string | null
  updated_by: string | null
}

/** A person's name as the API sends it, or "Sample data" for a record no one added (AU8). */
export function authorName(name: string | null): string {
  return name ?? 'Sample data'
}

/** A name followed by its date in secondary ink, such as "Sam Rivera · Mar 4, 2026". */
function Stamp({ name, at }: { name: string | null; at: string }) {
  return (
    <>
      {authorName(name)}
      <span className="text-ink-muted">
        <span aria-hidden="true" className="mx-1.5">
          ·
        </span>
        <time className="num" dateTime={at}>
          {formatDate(at)}
        </time>
      </span>
    </>
  )
}

/** Whether a record has been changed since it was added. */
export function wasChanged(record: Stamped): boolean {
  return parseISO(record.updated_at).getTime() > parseISO(record.created_at).getTime()
}

/**
 * The rows that end a record's details: "Added by", and "Last changed by" once the record
 * has been changed since it was added (AU8). For `DetailList`, so they share its columns.
 */
export function addedByItems(record: Stamped) {
  const items = [
    { label: 'Added by', value: <Stamp name={record.created_by} at={record.created_at} /> },
  ]
  if (wasChanged(record))
    items.push({
      label: 'Last changed by',
      value: <Stamp name={record.updated_by} at={record.updated_at} />,
    })
  return items
}
