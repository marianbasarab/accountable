import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it } from "vitest";

import { queryDefaults } from "../../lib/queryDefaults";
import { mockApi, user } from "../../test-utils";
import type { PaidInvoice } from "../queries";
import { PaidInvoices } from "./PaidInvoices";

function row(id: number, changes: Partial<PaidInvoice> = {}): PaidInvoice {
  return {
    id,
    number: `INV-${String(id).padStart(4, "0")}`,
    issue_order: id,
    organization: { id: 1, name: "Harbor & Pine" },
    deal: { id: 100 + id, name: `Deal ${id}` },
    issue_date: "2026-09-01",
    paid_on: `2026-09-${String(10 + id).padStart(2, "0")}`,
    days_to_pay: 10 + id,
    total_cents: String(100000 * id),
    ...changes,
  };
}

const ROWS: PaidInvoice[] = [
  row(1, { paid_on: "2026-09-20", days_to_pay: 19, issue_date: "2026-09-01" }),
  row(2, {
    paid_on: "2026-10-05",
    days_to_pay: 1,
    issue_date: "2026-10-04",
    organization: { id: 2, name: "Quarry Lane" },
  }),
  row(3, { paid_on: "2026-10-05", days_to_pay: 0, issue_date: "2026-10-05", deal: { id: 9, name: "Pilot program" } }),
  // Issued under a new prefix after INV-0003, so it sorts after it by number though "B" comes first.
  row(4, { number: "B-0004", paid_on: "2026-08-01", days_to_pay: 28, issue_date: "2026-07-04" }),
];

function open(rows: unknown = ROWS, path = "/invoices/paid") {
  const calls = mockApi({ "GET /invoices/paid": rows });
  const router = createMemoryRouter(
    [
      { path: "/invoices/paid", element: <PaidInvoices /> },
      { path: "/invoices/:id", element: <p>The invoice's page</p> },
    ],
    { initialEntries: [path] },
  );
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: queryDefaults })}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { calls, router };
}

function shownRows() {
  return within(screen.getByRole("table"))
    .getAllByRole("row")
    .slice(1)
    .map((tableRow) => within(tableRow).getAllByRole("cell")[0].textContent);
}

function totalLine() {
  return screen.getByText(/paid across/).parentElement!.textContent;
}

async function sortBy(heading: string) {
  await user().click(screen.getByRole("button", { name: heading }));
}

describe("the Paid invoices table", () => {
  it("has the title with no Add button, and its seven columns in order", async () => {
    open();
    await screen.findByRole("table");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Paid invoices");
    expect(screen.queryByRole("button", { name: /^(New|Add)/ })).toBeNull();
    const headings = within(screen.getByRole("table"))
      .getAllByRole("columnheader")
      .map((heading) => heading.textContent);
    expect(headings).toEqual(["Number", "Organization", "Deal", "Issued", "Paid on", "Days to pay", "Total"]);
  });

  it("starts with Paid on newest first, a tie coming with the latest issued first", async () => {
    open();
    await screen.findByRole("table");
    expect(shownRows()).toEqual(["INV-0003", "INV-0002", "INV-0001", "B-0004"]);
    expect(screen.getByRole("columnheader", { name: "Paid on" }).getAttribute("aria-sort")).toBe("descending");
  });

  it("sorts each heading ascending, then descending", async () => {
    open();
    await screen.findByRole("table");
    await sortBy("Number");
    expect(shownRows()).toEqual(["INV-0001", "INV-0002", "INV-0003", "B-0004"]);
    await sortBy("Number");
    expect(shownRows()).toEqual(["B-0004", "INV-0003", "INV-0002", "INV-0001"]);
    await sortBy("Days to pay");
    expect(shownRows()).toEqual(["INV-0003", "INV-0002", "INV-0001", "B-0004"]);
    await sortBy("Days to pay");
    expect(shownRows()).toEqual(["B-0004", "INV-0001", "INV-0002", "INV-0003"]);
    await sortBy("Total");
    expect(shownRows()).toEqual(["INV-0001", "INV-0002", "INV-0003", "B-0004"]);
    await sortBy("Total");
    expect(shownRows()).toEqual(["B-0004", "INV-0003", "INV-0002", "INV-0001"]);
    await sortBy("Issued");
    expect(shownRows()).toEqual(["B-0004", "INV-0001", "INV-0002", "INV-0003"]);
    await sortBy("Issued");
    expect(shownRows()).toEqual(["INV-0003", "INV-0002", "INV-0001", "B-0004"]);
    await sortBy("Paid on");
    expect(shownRows()).toEqual(["B-0004", "INV-0001", "INV-0003", "INV-0002"]);
    await sortBy("Organization");
    expect(shownRows()).toEqual(["B-0004", "INV-0003", "INV-0001", "INV-0002"]);
    await sortBy("Deal");
    expect(shownRows()).toEqual(["INV-0001", "INV-0002", "B-0004", "INV-0003"]);
  });

  it("writes days as 28 days, 1 day and 0 days, and money with its cents", async () => {
    open();
    const first = (await screen.findByRole("link", { name: "INV-0003" })).closest("tr")!;
    expect(within(first).getByText("0 days")).toBeTruthy();
    expect(within(first).getByText("$3,000.00")).toBeTruthy();
    expect(within(screen.getByRole("link", { name: "INV-0002" }).closest("tr")!).getByText("1 day")).toBeTruthy();
    expect(within(screen.getByRole("link", { name: "B-0004" }).closest("tr")!).getByText("28 days")).toBeTruthy();
  });

  it("searches the number, the organization and the deal, ignoring case, and not the Bill to", async () => {
    open();
    await screen.findByRole("table");
    await user().type(screen.getByRole("searchbox"), "inv-0002");
    expect(shownRows()).toEqual(["INV-0002"]);
    await user().clear(screen.getByRole("searchbox"));
    await user().type(screen.getByRole("searchbox"), "QUARRY");
    expect(shownRows()).toEqual(["INV-0002"]);
    await user().clear(screen.getByRole("searchbox"));
    await user().type(screen.getByRole("searchbox"), "pilot");
    expect(shownRows()).toEqual(["INV-0003"]);
    await user().clear(screen.getByRole("searchbox"));
    await user().type(screen.getByRole("searchbox"), "Attn");
    expect(screen.getByText("No invoices match.")).toBeTruthy();
  });

  it("opens an invoice's page from its row, a link reached and opened by keyboard", async () => {
    const { router } = open();
    const link = await screen.findByRole("link", { name: "INV-0002" });
    expect(link.getAttribute("href")).toBe("/invoices/2");
    link.focus();
    expect(document.activeElement).toBe(link);
    await user().keyboard("{Enter}");
    expect(router.state.location.pathname).toBe("/invoices/2");
    expect(await screen.findByText("The invoice's page")).toBeTruthy();
  });
});

describe("the total line", () => {
  it("adds the rows' totals with their cents, and counts them", async () => {
    open();
    await screen.findByRole("table");
    expect(totalLine()).toBe("$10,000.00 paid across 4 invoices");
  });

  it("says 1 invoice for one", async () => {
    open([row(1, { total_cents: "4825000" })]);
    await screen.findByRole("table");
    expect(totalLine()).toBe("$48,250.00 paid across 1 invoice");
  });

  it("follows the search, down to $0.00 across 0 invoices", async () => {
    open();
    await screen.findByRole("table");
    await user().type(screen.getByRole("searchbox"), "inv-000");
    expect(totalLine()).toBe("$6,000.00 paid across 3 invoices");
    await user().type(screen.getByRole("searchbox"), "9");
    expect(totalLine()).toBe("$0.00 paid across 0 invoices");
    expect(screen.getByRole("button", { name: "Clear search" })).toBeTruthy();
  });

  it("adds two totals past 2^53 cents exactly", async () => {
    open([row(1, { total_cents: "9007199254740993" }), row(2, { total_cents: "9007199254740993" })]);
    await screen.findByRole("table");
    expect(totalLine()).toBe("$180,143,985,094,819.86 paid across 2 invoices");
  });

  it("counts every row the search leaves, not the page shown, over 50 rows", async () => {
    const many = Array.from({ length: 60 }, (_, index) =>
      row(index + 1, { total_cents: "100", paid_on: "2026-10-01" }),
    );
    open(many);
    await screen.findByRole("table");
    expect(shownRows()).toHaveLength(50);
    expect(totalLine()).toBe("$60.00 paid across 60 invoices");
  });

  it("sits between the search box and the table", async () => {
    open();
    await screen.findByRole("table");
    const line = screen.getByText(/paid across/);
    expect(screen.getByRole("searchbox").compareDocumentPosition(line) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(line.compareDocumentPosition(screen.getByRole("table")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe("with no paid invoices, and when it can't be read", () => {
  it("says there are none, with no total line and no button", async () => {
    open([]);
    expect(await screen.findByText("No paid invoices yet.")).toBeTruthy();
    expect(screen.queryByText(/paid across/)).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("says so on a failed first read, and Try again reads it", async () => {
    let broken = true;
    mockApi({
      "GET /invoices/paid": () =>
        broken ? { status: 500, body: { detail: "Something went wrong." } } : { body: ROWS },
    });
    const router = createMemoryRouter([{ path: "/invoices/paid", element: <PaidInvoices /> }], {
      initialEntries: ["/invoices/paid"],
    });
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: queryDefaults })}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    expect((await screen.findByRole("alert")).textContent).toContain("Couldn't load this.");
    expect(screen.queryByRole("table")).toBeNull();
    broken = false;
    await user().click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("link", { name: "INV-0002" })).toBeTruthy();
  });

  it("keeps the rows when a later read fails", async () => {
    let broken = false;
    mockApi({
      "GET /invoices/paid": () =>
        broken ? { status: 500, body: { detail: "Something went wrong." } } : { body: ROWS },
    });
    const client = new QueryClient({ defaultOptions: queryDefaults });
    const router = createMemoryRouter([{ path: "/invoices/paid", element: <PaidInvoices /> }], {
      initialEntries: ["/invoices/paid"],
    });
    render(
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    await screen.findByRole("table");
    broken = true;
    await client.invalidateQueries({ queryKey: ["invoices"] });
    expect((await screen.findByRole("alert")).textContent).toContain("Couldn't refresh this");
    expect(shownRows()).toHaveLength(4);
    expect(totalLine()).toBe("$10,000.00 paid across 4 invoices");
  });

  it("is refreshed by every write that reads the invoices again, since its key sits under invoices", async () => {
    const calls = mockApi({ "GET /invoices/paid": ROWS });
    const client = new QueryClient({ defaultOptions: queryDefaults });
    const router = createMemoryRouter([{ path: "/invoices/paid", element: <PaidInvoices /> }], {
      initialEntries: ["/invoices/paid"],
    });
    render(
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    await screen.findByRole("table");
    const reads = () => calls.filter((call) => call.path === "/invoices/paid").length;
    expect(reads()).toBe(1);
    // What every payment, issue, void and delete does after it saves (useWrite).
    await client.invalidateQueries();
    expect(reads()).toBe(2);
  });
});
