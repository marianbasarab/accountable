import type { APIRequestContext, Locator, Page } from "@playwright/test";

import { expect, test } from "./fixtures";
import {
  addBill,
  addIssuedInvoice,
  addOrganization,
  booksBalances,
  booksEntries,
  deletePayment,
  isoDay,
  markBillPaid,
  recordPayment,
  resetToSampleData,
  setOpeningBalance,
} from "./helpers";

test.beforeAll(resetToSampleData);

const PAGES = [
  {
    title: "Profit and loss",
    address: "/accounting/profit-and-loss",
    words:
      "This report will show what the business earned and what it spent, month by month, and the profit or loss that leaves.",
  },
  {
    title: "Balance sheet",
    address: "/accounting/balance-sheet",
    words:
      "This report will show what the business owns and what it owes on any day you choose, and what's left for the owner.",
  },
  {
    title: "Journal",
    address: "/accounting/journal",
    words: "This page will list every entry in the books, with the invoice, payment or bill it came from.",
  },
  {
    title: "Aged balances",
    address: "/accounting/aged-balances",
    words: "This report will show what customers owe us and what we owe suppliers, grouped by how late each is.",
  },
] as const;

const PANEL = { light: "rgb(255, 255, 255)", dark: "rgb(11, 50, 64)" };

function menuButton(page: Page) {
  return page.getByRole("banner").getByRole("button", { name: /^Menu( for .+)?$/ });
}

async function chooseTheme(page: Page, theme: "Light" | "Dark") {
  await menuButton(page).click();
  await page.getByRole("menuitemradio", { name: theme }).click();
  await expect(page.locator("html")).toHaveAttribute("data-mode", theme.toLowerCase());
}

test.describe("the Accounting pages", () => {
  test("the menu holds Accounting between the theme and Company settings, with its four links", async ({ page }) => {
    await page.goto("/");
    // Not an eleventh section of the top bar. Counted first, because an open menu hides the rest of the page.
    await expect(page.getByRole("navigation", { name: "Sections" }).getByRole("link")).toHaveCount(10);
    await menuButton(page).click();
    const menu = page.getByRole("menu");
    await expect(menu.getByRole("group", { name: "Accounting" }).getByRole("menuitem")).toHaveText(
      PAGES.map(({ title }) => title),
    );
    const down = async (locator: Locator) => (await locator.boundingBox())!.y;
    const theme = await down(menu.getByRole("group", { name: "Theme" }));
    const accounting = await down(menu.getByRole("group", { name: "Accounting" }));
    const settings = await down(menu.getByRole("menuitem", { name: "Company settings" }));
    expect(theme).toBeLessThan(accounting);
    expect(accounting).toBeLessThan(settings);
  });

  for (const { title, address, words } of PAGES) {
    test(`${title} opens from the menu with its title, its chip and its words, and survives a reload`, async ({
      page,
    }) => {
      await page.goto("/");
      await menuButton(page).click();
      await page.getByRole("menuitem", { name: title }).click();

      await expect(page).toHaveURL(new RegExp(`${address}$`));
      await expect(page.getByRole("menu")).toHaveCount(0);
      await expectPage(page, title, words);
      await page.reload();
      await expectPage(page, title, words);
    });
  }

  test("/accounting opens Profit and loss", async ({ page }) => {
    await page.goto("/accounting");
    await expect(page).toHaveURL(/\/accounting\/profit-and-loss$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Profit and loss");
  });

  for (const mode of ["light", "dark"] as const) {
    test(`a page's title is in Instrument Sans and its panel takes the panel color, in ${mode} mode`, async ({
      page,
    }) => {
      await page.goto("/accounting/journal");
      if (mode === "dark") await chooseTheme(page, "Dark");
      await expect(page.locator("html")).toHaveAttribute("data-mode", mode);
      await expect(page.getByRole("heading", { level: 1 })).toHaveCSS("font-family", /Instrument Sans/);
      const panel = page.getByRole("heading", { level: 2 }).locator("..");
      await expect(panel).toHaveCSS("background-color", PANEL[mode]);
      await expect(panel).toHaveCSS("border-top-width", "0px");
    });
  }
});

async function expectPage(page: Page, title: string, words: string) {
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
  await expect(page.getByText("Coming soon")).toBeVisible();
  await expect(page.getByText(words)).toBeVisible();
  // No top bar link is the current section.
  await expect(page.getByRole("navigation", { name: "Sections" }).locator("[aria-current=page]")).toHaveCount(0);
}

// The books after changes, through the API on the same copy (J19, J20)

type Records = { api: APIRequestContext };

/** Each account's balance alone: a reversal adds to both its debits and credits, so those never go back. */
function balancesOf(books: Awaited<ReturnType<typeof booksBalances>>) {
  return Object.fromEntries(Object.entries(books).map(([code, account]) => [code, account.balance]));
}

/** The four checks that need the records: the books balance, and Receivable and Payable match what the Money section says. */
async function expectTheBooksToAgree({ api }: Records, { cash = true } = {}) {
  const books = await booksBalances(api);
  const accounts = Object.values(books);
  expect(accounts.reduce((sum, account) => sum + account.debit, 0)).toBe(
    accounts.reduce((sum, account) => sum + account.credit, 0),
  );
  const owedToUs = (await (await api.get("/api/invoices/money")).json()).owed.cents;
  const weOwe = (await (await api.get("/api/bills/dashboard")).json()).owed.total_cents;
  expect(books["1100"].balance, "Receivable").toBe(Number(owedToUs));
  expect(books["2000"].balance, "Payable").toBe(Number(weOwe));
  // With no opening balance the cash flow has no balance to compare with.
  if (!cash) return;
  const { cash_today } = await (await api.get("/api/cash-flow")).json();
  expect(books["1000"].balance, "Cash today").toBe(Number(cash_today));
}

test.describe("the books after changes", () => {
  test.describe.configure({ mode: "serial" });

  test("start from the sample data with the books agreeing", async ({ request }) => {
    await expectTheBooksToAgree({ api: request });
    expect((await booksEntries(request)).count).toBeGreaterThan(200);
  });

  test("an invoice issued, a payment recorded and deleted", async ({ request }) => {
    const before = await booksBalances(request);
    const { invoice } = await addIssuedInvoice(request, "Books deal", 100000);
    await expectTheBooksToAgree({ api: request });
    const issued = await booksBalances(request);
    expect(issued["1100"].balance - before["1100"].balance).toBe(invoice.total_cents);
    // Revenue and Tax payable between them take the total.
    const taken = issued["4000"].balance - before["4000"].balance + issued["2100"].balance - before["2100"].balance;
    expect(taken).toBe(invoice.total_cents);

    const payment = await recordPayment(request, invoice.id, 50000);
    await expectTheBooksToAgree({ api: request });
    const paid = await booksBalances(request);
    expect(paid["1000"].balance - issued["1000"].balance).toBe(50000);
    expect(paid["1100"].balance - issued["1100"].balance).toBe(-50000);

    await deletePayment(request, invoice.id, payment);
    await expectTheBooksToAgree({ api: request });
    expect(balancesOf(await booksBalances(request))).toEqual(balancesOf(issued));

    const entries = (await booksEntries(request, `source_type=payment&source_id=${payment}`)).entries;
    expect(entries.map((entry) => entry.kind)).toEqual(["payment_deleted", "payment_recorded"]);
    expect(entries[0].reverses_id).toBe(entries[1].id);
    expect(entries[0].link).toBe(`/invoices/${invoice.id}`);
  });

  test("a bill added, changed, marked paid and unpaid, and deleted", async ({ request }) => {
    const before = await booksBalances(request);
    const supplier = await addOrganization(request, "Books Supplier");
    const bill = await addBill(request, {
      organization_id: supplier.id,
      amount_cents: 100000,
      tax_cents: 8000,
      category: "travel",
    });
    await expectTheBooksToAgree({ api: request });
    const added = await booksBalances(request);
    expect(added["5300"].balance - before["5300"].balance).toBe(108000);
    expect(added["2000"].balance - before["2000"].balance).toBe(108000);

    const changed = await request.patch(`/api/bills/${bill.id}`, { data: { category: "office", amount_cents: 50000 } });
    expect(changed.ok()).toBe(true);
    await expectTheBooksToAgree({ api: request });
    const moved = await booksBalances(request);
    expect(moved["5300"].balance).toBe(before["5300"].balance);
    expect(moved["5400"].balance - before["5400"].balance).toBe(58000);

    await markBillPaid(request, bill.id, isoDay());
    await expectTheBooksToAgree({ api: request });
    expect((await booksBalances(request))["2000"].balance).toBe(before["2000"].balance);

    await markBillPaid(request, bill.id, null);
    await expectTheBooksToAgree({ api: request });
    expect((await booksBalances(request))["2000"].balance - before["2000"].balance).toBe(58000);

    expect((await request.delete(`/api/bills/${bill.id}`)).status()).toBe(204);
    await expectTheBooksToAgree({ api: request });
    expect(balancesOf(await booksBalances(request))).toEqual(balancesOf(before));
    const reached = await booksEntries(request, `source_type=bill&source_id=${bill.id}`);
    expect(reached.count).toBeGreaterThan(4);
    expect(reached.entries[0].link).toBe(`/bills/${bill.id}`);
  });

  test("an opening balance saved, moved, set below zero and cleared", async ({ request }) => {
    for (const [cents, on] of [
      [5_000_000, isoDay(-400)],
      [5_000_000, isoDay(-390)],
      [-250_000, isoDay(-390)],
      [null, null],
    ] as const) {
      await setOpeningBalance(request, cents, on);
      await expectTheBooksToAgree({ api: request }, { cash: cents !== null });
    }
    expect((await booksBalances(request))["3000"].balance).toBe(0);
  });
});

// The opening balance test above clears the sample company's, so the next file starts from the sample data.
test.afterAll(resetToSampleData);
