import {
  columnFilteringFeature,
  createColumnHelper,
  createFilteredRowModel,
  createPaginatedRowModel,
  createSortedRowModel,
  filterFn_includesString,
  globalFilteringFeature,
  rowPaginationFeature,
  rowSortingFeature,
  sortFn_basic,
  sortFn_text,
  tableFeatures,
  useTable,
  type ColumnDef,
  type PaginationState,
  type SortingState,
} from '@tanstack/react-table'
import { ArrowDown, ArrowUp, Pencil, Plus, Search, Trash } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { Button } from './Button'
import { PageHeader } from './PageHeader'

export const PAGE_SIZE = 25

export const tableFeaturesSet = tableFeatures({
  rowSortingFeature,
  columnFilteringFeature,
  globalFilteringFeature,
  rowPaginationFeature,
  filteredRowModel: createFilteredRowModel(),
  sortedRowModel: createSortedRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
  sortFns: { text: sortFn_text, basic: sortFn_basic },
  filterFns: { includesString: filterFn_includesString },
})

export type TableFeatures = typeof tableFeaturesSet
export type TableColumn<T> = ColumnDef<TableFeatures, T, unknown>

/** Columns for a table: text columns are searched (T1); set `enableGlobalFilter: false` on figures. */
export function columnHelper<T>() {
  return createColumnHelper<TableFeatures, T>()
}

type Noun = { singular: string; plural: string }

export type DataTableProps<T extends { id: number }> = {
  title: string
  accent?: ReactNode
  noun: Noun
  rows: T[]
  columns: TableColumn<T>[]
  /** Where clicking a row goes (T6). */
  hrefFor: (row: T) => string
  onAdd: () => void
  onEdit: (row: T) => void
  onDelete: (row: T) => void
  /** Filters shown beside the search box, such as the contacts status filter. */
  filters?: ReactNode
  /** Changes when the filter changes, to go back to the first page (T8). */
  filterKey?: string
  /** The name of the filter in use, such as "Customers", for the no-match line (T7). Unset when showing all. */
  filterName?: string
  /** A newly added row: the table shows the page it lands on (T8). */
  focusId?: number | null
}

/** One table for the three sections (T1 to T9, G7). Every row is loaded once; search, sort and pages
 * are worked out in the browser. */
export function DataTable<T extends { id: number }>({
  title,
  accent,
  noun,
  rows,
  columns,
  hrefFor,
  onAdd,
  onEdit,
  onDelete,
  filters,
  filterKey = '',
  filterName,
  focusId = null,
}: DataTableProps<T>) {
  const navigate = useNavigate()
  const [globalFilter, setGlobalFilter] = useState('')
  const [sorting, setSorting] = useState<SortingState>([])
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: PAGE_SIZE,
  })

  const allColumns = useMemo<TableColumn<T>[]>(
    () => [
      ...columns,
      {
        id: 'actions',
        header: () => <span className="sr-only">Actions</span>,
        enableSorting: false,
        enableGlobalFilter: false,
        cell: ({ row }) => (
          <div className="flex justify-end gap-1">
            <Button
              size="sm"
              variant="quiet"
              onClick={() => onEdit(row.original)}
              aria-label={`Edit ${rowName(row.original)}`}
            >
              <Pencil size={14} aria-hidden="true" />
              Edit
            </Button>
            <Button
              size="sm"
              variant="quiet"
              className="text-raspberry-ink hover:bg-raspberry-tint"
              onClick={() => onDelete(row.original)}
              aria-label={`Delete ${rowName(row.original)}`}
            >
              <Trash size={14} aria-hidden="true" />
              Delete
            </Button>
          </div>
        ),
      },
    ],
    [columns, onEdit, onDelete],
  )

  const table = useTable({
    features: tableFeaturesSet,
    columns: allColumns,
    data: rows,
    state: { globalFilter, sorting, pagination },
    onGlobalFilterChange: setGlobalFilter,
    onSortingChange: (updater) => {
      setSorting(updater)
      setPagination((p) => ({ ...p, pageIndex: 0 }))
    },
    onPaginationChange: setPagination,
    globalFilterFn: 'includesString',
    sortDescFirst: false,
    enableMultiSort: false,
    autoResetPageIndex: false,
    getRowId: (row) => String(row.id),
  })

  // Back to the first page when the filter changes (T8).
  const [pagedFilterKey, setPagedFilterKey] = useState(filterKey)
  if (filterKey !== pagedFilterKey) {
    setPagedFilterKey(filterKey)
    setPagination((p) => ({ ...p, pageIndex: 0 }))
  }

  // Show the page a new record lands on (T8), once its row has arrived.
  const processed = table.getPrePaginatedRowModel().rows
  const [shownFocusId, setShownFocusId] = useState<number | null>(null)
  const focusIndex =
    focusId == null || focusId === shownFocusId
      ? -1
      : processed.findIndex((row) => row.original.id === focusId)
  if (focusIndex >= 0) {
    setShownFocusId(focusId)
    setPagination((p) => ({ ...p, pageIndex: Math.floor(focusIndex / PAGE_SIZE) }))
  }

  // Stay on a page that exists when rows go away.
  const total = processed.length
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE))
  if (pagination.pageIndex > pageCount - 1) {
    setPagination((p) => ({ ...p, pageIndex: pageCount - 1 }))
  }

  const pageRows = table.getRowModel().rows
  const first = total === 0 ? 0 : pagination.pageIndex * PAGE_SIZE + 1
  const last = Math.min(total, (pagination.pageIndex + 1) * PAGE_SIZE)
  const singular = noun.singular.charAt(0).toUpperCase() + noun.singular.slice(1)

  return (
    <>
      <PageHeader
        title={title}
        accent={accent}
        actions={
          <Button variant="primary" onClick={onAdd}>
            <Plus size={15} aria-hidden="true" />
            Add {noun.singular}
          </Button>
        }
      >
        <label className="flex h-9 min-w-[280px] items-center gap-2 rounded-control bg-field px-3 text-ink-muted shadow-[inset_0_0_0_1px_var(--color-input-line)] focus-within:shadow-[inset_0_0_0_2px_var(--color-focus)]">
          <Search size={15} aria-hidden="true" />
          <span className="sr-only">Search {noun.plural}</span>
          <input
            type="search"
            value={globalFilter}
            onChange={(event) => {
              setGlobalFilter(event.target.value)
              setPagination((p) => ({ ...p, pageIndex: 0 }))
            }}
            placeholder={`Search ${noun.plural}`}
            className="h-full w-full bg-transparent text-[14px] text-ink placeholder:text-ink-muted/80 focus:outline-none"
          />
        </label>
        {filters}
      </PageHeader>

      <section className="panel px-2 pt-1 pb-2" aria-label={`${singular} table`}>
        <table className="w-full border-separate border-spacing-0 text-left">
          <thead>
            {table.getHeaderGroups().map((group) => (
              <tr key={group.id}>
                {group.headers.map((header) => {
                  const sorted = header.column.getIsSorted()
                  const canSort = header.column.getCanSort()
                  const align = (header.column.columnDef.meta as { align?: string } | undefined)
                    ?.align
                  return (
                    <th
                      key={header.id}
                      scope="col"
                      aria-sort={
                        sorted === 'asc'
                          ? 'ascending'
                          : sorted === 'desc'
                            ? 'descending'
                            : undefined
                      }
                      className={`sticky top-0 z-10 border-b border-divider bg-panel px-3 py-3 text-[12px] font-medium text-ink-muted ${
                        align === 'right' ? 'text-right' : ''
                      }`}
                    >
                      {canSort ? (
                        <button
                          type="button"
                          onClick={header.column.getToggleSortingHandler()}
                          className={`inline-flex items-center gap-1 rounded-[4px] hover:text-ink ${sorted ? 'text-ink' : ''}`}
                        >
                          <table.FlexRender header={header} />
                          {sorted === 'asc' && (
                            <ArrowUp size={13} aria-hidden="true" data-testid="sort-asc" />
                          )}
                          {sorted === 'desc' && (
                            <ArrowDown size={13} aria-hidden="true" data-testid="sort-desc" />
                          )}
                        </button>
                      ) : (
                        <table.FlexRender header={header} />
                      )}
                    </th>
                  )
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {pageRows.map((row) => (
              <tr
                key={row.id}
                onClick={(event) => {
                  const target = event.target as HTMLElement
                  if (target.closest('a, button, input, label')) return
                  navigate(hrefFor(row.original))
                }}
                className="cursor-pointer hover:bg-row-hover"
              >
                {row.getAllCells().map((cell) => {
                  const align = (cell.column.columnDef.meta as { align?: string } | undefined)
                    ?.align
                  return (
                    <td
                      key={cell.id}
                      className={`border-b border-divider px-3 py-2.5 align-middle text-[14px] first:rounded-l-control last:rounded-r-control ${
                        align === 'right' ? 'text-right' : ''
                      }`}
                    >
                      <table.FlexRender cell={cell} />
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>

        {total === 0 && (
          <p className="px-3 py-8 text-center text-ink-muted">
            {noMatchLine(noun.plural, globalFilter, filterName)}
          </p>
        )}

        <div className="flex items-center justify-between px-3 pt-3 pb-1.5">
          <p className="num text-[12px] text-ink-muted" aria-live="polite">
            {total === 0 ? `0 ${noun.plural}` : `${first} to ${last} of ${total}`}
          </p>
          <div className="flex gap-2">
            <Button
              size="sm"
              onClick={() => table.previousPage()}
              disabled={!table.getCanPreviousPage()}
            >
              Previous
            </Button>
            <Button size="sm" onClick={() => table.nextPage()} disabled={!table.getCanNextPage()}>
              Next
            </Button>
          </div>
        </div>
      </section>
    </>
  )
}

/** What an empty table says (T7): the search and the filter that left nothing, or that there are no rows yet. */
export function noMatchLine(plural: string, search: string, filterName?: string): string {
  if (search && filterName) return `No ${plural} match "${search}" in ${filterName}.`
  if (search) return `No ${plural} match "${search}".`
  if (filterName) return `No ${plural} match the ${filterName} filter.`
  return `No ${plural} yet.`
}

function rowName(row: { id: number }): string {
  return (row as unknown as { name?: string }).name ?? `#${row.id}`
}
