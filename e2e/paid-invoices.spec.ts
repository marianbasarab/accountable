import type { Page } from "@playwright/test";

import { expect, test } from "./fixtures";
import {
  API,
  addIssuedInvoice,
  addLinkedDeal,
  deletePayment,
  emptyDatabase,
  isoDay,
  recordPayment,
  resetToSampleData,
  startInvoice,
} from "./helpers";

// Paid invoices needs the sample invoices to compare with Invoices' Paid filter, so each test starts from them.
test.beforeEach(resetToSampleData);

/** The first cell of each row of the table: the numbers, in the order shown. */
async function numbers(page: Page) {
  return page.locator("tbody tr").evaluateAll((rows) => rows.map((row) => row.querySelector("td")!.textContent!));
}

/** The total line's words, such as "$48,250.00 paid across 12 invoices". */
function totalLine(page: Page) {
  return page.getByText(/paid across/).locator("..");
}

/** "$1,250.00" in whole cents. */
function cents(text: string) {
  return Number(text.replace(/[$,.]/g, ""));
}

async function sumOfTotals(page: Page) {
  const totals = await page
    .locator("tbody tr")
    .evaluateAll((rows) => rows.map((row) => row.lastElementChild!.textContent!));
  return totals.reduce((sum, total) => sum + cents(total), 0);
}

function money(value: number) {
  const rest = value % 100;
  return `$${((value - rest) / 100).toLocaleString("en-US")}.${String(rest).padStart(2, "0")}`;
}

async function openPaid(page: Page, address = "/invoices/paid") {
  await page.goto(address);
  await expect(page.getByRole("heading", { level: 1, name: "Paid invoices" })).toBeVisible();
  await expect(page.locator("tbody tr").first()).toBeVisible();
}

async function paidThroughTheFilter(page: Page) {
  await page.goto("/invoices?status=paid");
  await expect(page.locator("tbody tr").first()).toBeVisible();
  const count = Number(
    (await page.getByRole("group", { name: "Filter by status" }).getByRole("button", { name: /^Paid/ }).innerText())
      .replace("Paid", "")
      .trim(),
  );
  return { count, numbers: await numbers(page) };
}

test("lists the invoices Invoices' Paid filter counts, the same count and the same numbers", async ({ page }) => {
  const filter = await paidThroughTheFilter(page);
  expect(filter.count).toBeGreaterThan(0);
  expect(filter.numbers).toHaveLength(filter.count);

  await openPaid(page);
  const listed = await numbers(page);
  expect(listed).toHaveLength(filter.count);
  expect([...listed].sort()).toEqual([...filter.numbers].sort());
  await expect(totalLine(page)).toContainText(`paid across ${filter.count} invoices`);
});

test("an invoice joins the page with the payment that clears it, and leaves when that payment is deleted", async ({
  page,
  request,
}) => {
  const { invoice } = await addIssuedInvoice(request, "Cleared", 100000);
  const total: number = invoice.total_cents;
  await recordPayment(request, invoice.id, 1);
  await openPaid(page);
  await expect(page.getByRole("link", { name: invoice.number! })).toHaveCount(0);

  const clearing = await recordPayment(request, invoice.id, total - 1, isoDay());
  await openPaid(page);
  const row = page.getByRole("row").filter({ has: page.getByRole("link", { name: invoice.number! }) });
  await expect(row).toHaveCount(1);
  await expect(row).toContainText("0 days");
  await expect(row.getByRole("cell").nth(4)).toHaveText(/^[A-Z][a-z]{2} \d{1,2}, \d{4}$/);

  await deletePayment(request, invoice.id, clearing);
  await openPaid(page);
  await expect(page.getByRole("link", { name: invoice.number! })).toHaveCount(0);
});

test("a payment recorded on an invoice's page puts it on the page, and deleting it takes it off, without a reload", async ({
  page,
  request,
}) => {
  const { invoice } = await addIssuedInvoice(request, "Through the page", 100000);
  const sections = page.getByRole("navigation", { name: "Sections" });
  await page.goto(`/invoices/${invoice.id}`);
  await sections.getByRole("link", { name: "Paid invoices" }).click();
  await expect(page.locator("tbody tr").first()).toBeVisible();
  await expect(page.getByRole("link", { name: invoice.number! })).toHaveCount(0);

  await sections.getByRole("link", { name: "Invoices", exact: true }).click();
  await page.getByRole("link", { name: invoice.number! }).click();
  await page.getByRole("button", { name: "Record payment" }).click();
  const form = page.getByRole("dialog", { name: "Record payment" });
  await form.getByLabel("Amount").fill(money(invoice.total_cents).replace(/[$,]/g, ""));
  await form.getByRole("button", { name: "Record payment" }).click();
  await expect(page.getByRole("button", { name: /^Delete payment of / })).toBeVisible();

  await sections.getByRole("link", { name: "Paid invoices" }).click();
  await expect(page.getByRole("link", { name: invoice.number! })).toBeVisible();

  await page.getByRole("link", { name: invoice.number! }).click();
  await page.getByRole("button", { name: /^Delete payment of / }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete payment" }).click();
  await expect(page.getByRole("button", { name: /^Delete payment of / })).toHaveCount(0);
  await sections.getByRole("link", { name: "Paid invoices" }).click();
  await expect(page.locator("tbody tr").first()).toBeVisible();
  await expect(page.getByRole("link", { name: invoice.number! })).toHaveCount(0);
});

test("a part paid, void or draft invoice is never listed", async ({ page, request }) => {
  const part = await addIssuedInvoice(request, "Part paid one", 100000);
  await recordPayment(request, part.invoice.id, 100);
  const voided = await addIssuedInvoice(request, "Void one", 100000);
  const reply = await request.post(`${API}/invoices/${voided.invoice.id}/void`, { data: {} });
  expect(reply.ok()).toBe(true);
  const { deal } = await addLinkedDeal(request, "Draft one", { stage: "won", close_date: isoDay() });
  await startInvoice(request, deal.id);

  await openPaid(page);
  for (const number of [part.invoice.number!, voided.invoice.number!]) {
    await expect(page.getByRole("link", { name: number })).toHaveCount(0);
  }
  await expect(page.getByRole("link", { name: "Draft" })).toHaveCount(0);
});

test("a row opens its invoice's page, and Back returns to the same search and sort", async ({ page }) => {
  await openPaid(page);
  await page.getByRole("button", { name: "Days to pay" }).click();
  await page.getByRole("button", { name: "Days to pay" }).click();
  const first = (await numbers(page))[0];
  await page.getByRole("searchbox").fill("INV-");
  await expect(page).toHaveURL(/q=INV-/);
  const address = page.url();

  await page.getByRole("link", { name: first }).click();
  await expect(page.getByRole("heading", { level: 1, name: first })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Sections" }).locator('a[aria-current="page"]')).toHaveText(
    "Invoices",
  );

  await page.goBack();
  await expect(page).toHaveURL(address);
  await expect(page.getByRole("searchbox")).toHaveValue("INV-");
  await expect(page.getByRole("columnheader", { name: "Days to pay" })).toHaveAttribute("aria-sort", "descending");
  await expect(page.getByRole("navigation", { name: "Sections" }).locator('a[aria-current="page"]')).toHaveText(
    "Paid invoices",
  );
});

test("the total line equals the sum of the rows shown, after a search and after a sort", async ({ page }) => {
  await openPaid(page);
  expect(await sumOfTotals(page)).toBeGreaterThan(0);
  await expect(totalLine(page)).toContainText(money(await sumOfTotals(page)));

  await page.getByRole("button", { name: "Total" }).click();
  await expect(page.getByRole("columnheader", { name: "Total" })).toHaveAttribute("aria-sort", "ascending");
  await expect(totalLine(page)).toContainText(money(await sumOfTotals(page)));

  const word = (await page.locator("tbody tr").first().getByRole("cell").nth(1).innerText()).split(" ")[0];
  await page.getByRole("searchbox").fill(word);
  await expect(page.locator("tbody tr").filter({ hasNotText: word })).toHaveCount(0);
  const shown = (await numbers(page)).length;
  await expect(totalLine(page)).toContainText(`paid across ${shown} invoice`);
  await expect(totalLine(page)).toContainText(money(await sumOfTotals(page)));

  await page.getByRole("searchbox").fill("no such thing anywhere");
  await expect(totalLine(page)).toHaveText("$0.00 paid across 0 invoices");
  await page.getByRole("button", { name: "Clear search" }).click();
  await expect(page.locator("tbody tr").first()).toBeVisible();
});

test("every column heading sorts, ascending and then descending", async ({ page }) => {
  await openPaid(page);
  await expect(page.getByRole("columnheader", { name: "Paid on" })).toHaveAttribute("aria-sort", "descending");
  for (const heading of ["Number", "Organization", "Deal", "Issued", "Paid on", "Days to pay", "Total"]) {
    const column = page.getByRole("columnheader", { name: heading });
    await page.getByRole("button", { name: heading }).click();
    await expect(column).toHaveAttribute("aria-sort", "ascending");
    await page.getByRole("button", { name: heading }).click();
    await expect(column).toHaveAttribute("aria-sort", "descending");
  }
});

test("says there are none after Empty, with no total line and no button", async ({ page }) => {
  emptyDatabase();
  await page.goto("/invoices/paid");
  await expect(page.getByText("No paid invoices yet.")).toBeVisible();
  await expect(page.getByText(/paid across/)).toHaveCount(0);
  await expect(page.getByRole("main").getByRole("button")).toHaveCount(0);
});

test("works by keyboard: Tab reaches the search box and each row's link with a focus ring, and Enter opens it", async ({
  page,
}) => {
  await openPaid(page);
  await page.getByRole("button", { name: "Menu for Alex Rivera" }).focus();
  await page.keyboard.press("Tab");
  const search = page.getByRole("searchbox");
  await expect(search).toBeFocused();
  await expect(search).toHaveCSS("outline-style", "solid");

  await page.keyboard.press("Tab");
  const headings = await page.getByRole("columnheader").count();
  for (let press = 1; press < headings; press += 1) await page.keyboard.press("Tab");
  const first = page.locator("tbody tr").first().getByRole("link").first();
  await page.keyboard.press("Tab");
  await expect(first).toBeFocused();
  await expect(first).toHaveCSS("outline-style", "solid");
  const number = await first.innerText();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1, name: number })).toBeVisible();
});

test("lists the same rows in dark mode", async ({ page }) => {
  await openPaid(page);
  const light = await numbers(page);
  await page.addInitScript(() => localStorage.setItem("accountable-mode", "dark"));
  await openPaid(page);
  await expect(page.locator("html")).toHaveAttribute("data-mode", "dark");
  expect(await numbers(page)).toEqual(light);
});

test("a new paid invoice's Days to pay counts from its issue date to the payment's date", async ({ page, request }) => {
  const { invoice } = await addIssuedInvoice(request, "Quick payer", 50000);
  await recordPayment(request, invoice.id, invoice.total_cents);
  await openPaid(page);
  await page.getByRole("searchbox").fill(invoice.number!);
  const row = page.locator("tbody tr");
  await expect(row).toHaveCount(1);
  await expect(row).toContainText("0 days");
});
