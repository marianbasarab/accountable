import { useMemo } from "react";

import { DataTable, type TableColumn } from "../../components/DataTable";
import { PageHeader } from "../../components/PageHeader";
import { formatDate } from "../../lib/dates";
import { price } from "../../lib/money";
import { plural } from "../../lib/words";
import { usePaidInvoices, type PaidInvoice } from "../queries";

const COLUMNS: TableColumn<PaidInvoice>[] = [
  {
    id: "number",
    header: "Number",
    value: (row) => row.number,
    searchable: true,
    // In the order issued, whatever the prefix, as the Invoices table has it (V35).
    sortValue: (row) => row.issue_order,
    width: "w-[130px]",
    cell: (row) => <span className="num text-[13px]">{row.number}</span>,
  },
  { id: "organization", header: "Organization", value: (row) => row.organization?.name, searchable: true },
  { id: "deal", header: "Deal", value: (row) => row.deal.name, searchable: true },
  {
    id: "issued",
    header: "Issued",
    value: (row) => row.issue_date,
    numeric: true,
    width: "w-[120px]",
    cell: (row) => formatDate(row.issue_date),
  },
  {
    id: "paid_on",
    header: "Paid on",
    value: (row) => row.paid_on,
    numeric: true,
    width: "w-[120px]",
    cell: (row) => formatDate(row.paid_on),
  },
  {
    id: "days",
    header: "Days to pay",
    value: (row) => row.days_to_pay,
    numeric: true,
    width: "w-[120px]",
    cell: (row) => <span className={row.days_to_pay === 0 ? "text-muted" : ""}>{plural(row.days_to_pay, "day")}</span>,
  },
  {
    id: "total",
    header: "Total",
    value: (row) => row.total_cents,
    // One invoice's total fits a number exactly. Only their sum can't (V36).
    sortValue: (row) => Number(row.total_cents),
    numeric: true,
    width: "w-[140px]",
    cell: (row) => price(BigInt(row.total_cents)),
  },
];

/** "$48,250.00 paid across 12 invoices", the totals added as whole numbers so no cent is lost (V36). */
function TotalLine({ rows }: { rows: PaidInvoice[] }) {
  const cents = rows.reduce((sum, row) => sum + BigInt(row.total_cents), 0n);
  // 2px more each side of the table's 10px gap, so it sits 12px from the search and from the table.
  return (
    <p className="my-0.5 px-1">
      <span className="num font-semibold">{price(cents)}</span>
      <span className="text-muted"> paid across {plural(rows.length, "invoice")}</span>
    </p>
  );
}

/** The invoices that show as Paid, with when each was paid and how long it took (V32 to V38). */
export function PaidInvoices() {
  const paid = usePaidInvoices();
  // Invoices paid on the same day come latest issued first, the table keeping ties in this order (V35).
  const rows = useMemo(() => paid.data?.toSorted((a, b) => b.issue_order - a.issue_order), [paid.data]);
  const any = rows !== undefined && rows.length > 0;

  return (
    <>
      <PageHeader title="Paid invoices" />
      <DataTable
        noun="invoice"
        rows={rows}
        error={paid.error}
        onRetry={() => paid.refetch()}
        columns={COLUMNS}
        defaultSort={{ id: "paid_on", desc: true }}
        rowId={(row) => row.id}
        rowName={(row) => row.number}
        rowHref={(row) => `/invoices/${row.id}`}
        empty={{ none: "No paid invoices yet." }}
        caption={(matching) => (any ? <TotalLine rows={matching} /> : null)}
      />
    </>
  );
}
