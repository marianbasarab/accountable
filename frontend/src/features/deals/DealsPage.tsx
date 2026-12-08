import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import type { Deal } from '../../api/client'
import { Chip } from '../../components/Chip'
import { ConfirmDelete } from '../../components/ConfirmDelete'
import { columnHelper, DataTable } from '../../components/DataTable'
import { ErrorPanel, TableSkeleton } from '../../components/States'
import { formatDate, formatMoney, formatPercent, plural } from '../../lib/format'
import { STAGES, stageInfo } from '../../lib/stages'
import { dealDeletePreview, useDeals, useDeleteDeal } from './api'
import { useDealDialog } from './DealDialog'

const helper = columnHelper<Deal>()
const stageOrder = Object.fromEntries(STAGES.map((s, i) => [s.id, i]))

const columns = [
  helper.accessor('name', {
    header: 'Name',
    sortFn: 'text',
    cell: (info) => (
      <Link to={`/deals/${info.row.original.id}`} className="font-semibold hover:underline">
        {info.getValue()}
      </Link>
    ),
  }),
  helper.accessor('organization_name', {
    header: 'Organization',
    sortFn: 'text',
    cell: (info) => (
      <Link
        to={`/organizations/${info.row.original.organization_id}`}
        className="text-cerulean-ink hover:underline"
      >
        {info.getValue()}
      </Link>
    ),
  }),
  helper.accessor((row) => row.contact_name ?? '', {
    id: 'contact',
    header: 'Main contact',
    sortFn: 'text',
    cell: (info) => {
      const row = info.row.original
      return row.contact_id ? (
        <Link to={`/contacts/${row.contact_id}`} className="text-cerulean-ink hover:underline">
          {row.contact_name}
        </Link>
      ) : (
        <span className="text-ink-muted">No main contact</span>
      )
    },
  }),
  helper.accessor((row) => stageInfo(row.stage).label, {
    id: 'stage',
    header: 'Stage',
    // Sort by the stage order, not alphabetically.
    sortFn: (a, b) => stageOrder[a.original.stage] - stageOrder[b.original.stage],
    cell: (info) => <Chip stage={info.row.original.stage} />,
  }),
  helper.accessor('value', {
    header: 'Value',
    sortFn: 'basic',
    enableGlobalFilter: false,
    meta: { align: 'right' },
    cell: (info) => <span className="num">{formatMoney(info.getValue())}</span>,
  }),
  helper.accessor('probability', {
    header: 'Probability',
    sortFn: 'basic',
    enableGlobalFilter: false,
    meta: { align: 'right' },
    cell: (info) => <span className="num">{formatPercent(info.getValue())}</span>,
  }),
  helper.accessor('expected_revenue', {
    header: 'Expected revenue',
    sortFn: 'basic',
    enableGlobalFilter: false,
    meta: { align: 'right' },
    cell: (info) => <span className="num">{formatMoney(info.getValue())}</span>,
  }),
  helper.accessor('close_date', {
    header: 'Close date',
    sortFn: 'text',
    enableGlobalFilter: false,
    cell: (info) => (
      <span className="flex items-center gap-2 whitespace-nowrap">
        <span
          className={`num text-[13px] ${info.row.original.is_late ? 'font-semibold text-raspberry-ink' : ''}`}
        >
          {formatDate(info.getValue())}
        </span>
        {info.row.original.is_late && <Chip late />}
      </span>
    ),
  }),
]

export function DealsPage() {
  const deals = useDeals()
  const remove = useDeleteDeal()
  const { openDealForm, onDealAdded } = useDealDialog()
  const [deleting, setDeleting] = useState<Deal | null>(null)
  const [focusId, setFocusId] = useState<number | null>(null)

  // A new deal, added here or from the top bar, shows on the page it lands on (T8).
  useEffect(() => onDealAdded((deal) => setFocusId(deal.id)), [onDealAdded])

  const onEdit = useCallback((row: Deal) => openDealForm({ deal: row }), [openDealForm])
  const onDelete = useCallback((row: Deal) => setDeleting(row), [])
  const rows = useMemo(() => deals.data ?? [], [deals.data])
  const lateCount = rows.filter((d) => d.is_late).length

  if (deals.isPending) return <TableSkeleton />
  if (deals.isError) return <ErrorPanel what="deals" onRetry={() => deals.refetch()} />

  return (
    <>
      <DataTable
        title="Deals"
        accent={`${plural(rows.length, 'deal')}${lateCount ? `, ${lateCount} late` : ''}`}
        noun={{ singular: 'deal', plural: 'deals' }}
        rows={rows}
        columns={columns}
        hrefFor={(row) => `/deals/${row.id}`}
        onAdd={() => openDealForm()}
        onEdit={onEdit}
        onDelete={onDelete}
        focusId={focusId}
      />
      <ConfirmDelete
        kind="deal"
        target={deleting}
        onClose={() => setDeleting(null)}
        loadPreview={dealDeletePreview}
        onConfirm={async (id) => {
          await remove.mutateAsync(id)
          toast.success('Deal deleted')
        }}
      />
    </>
  )
}
