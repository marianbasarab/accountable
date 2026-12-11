import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it } from "vitest";

import { mockApi } from "../test-utils";
import { ACCOUNTING_LINKS } from "./links";
import { AgedBalances } from "./pages/AgedBalances";
import { BalanceSheet } from "./pages/BalanceSheet";
import { Journal } from "./pages/Journal";
import { ProfitAndLoss } from "./pages/ProfitAndLoss";

const PAGES = [
  {
    title: "Profit and loss",
    Page: ProfitAndLoss,
    words:
      "This report will show what the business earned and what it spent, month by month, and the profit or loss that leaves.",
  },
  {
    title: "Balance sheet",
    Page: BalanceSheet,
    words:
      "This report will show what the business owns and what it owes on any day you choose, and what's left for the owner.",
  },
  {
    title: "Journal",
    Page: Journal,
    words: "This page will list every entry in the books, with the invoice, payment or bill it came from.",
  },
  {
    title: "Aged balances",
    Page: AgedBalances,
    words: "This report will show what customers owe us and what we owe suppliers, grouped by how late each is.",
  },
];

let requests: ReturnType<typeof mockApi>;

beforeEach(() => {
  requests = mockApi({});
});

describe("the Accounting pages", () => {
  it.each(PAGES)("$title says it's coming soon, in its own words", ({ title, Page, words }) => {
    render(
      <MemoryRouter>
        <Page />
      </MemoryRouter>,
    );

    expect(screen.getByRole("heading", { level: 1, name: title })).toBeTruthy();
    expect(screen.getByText("Coming soon")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 2, name: title })).toBeTruthy();
    expect(screen.getByText(words)).toBeTruthy();
    expect(document.title).toBe(`${title} | Accountable`);
  });

  it("make no request to the backend", () => {
    for (const { Page } of PAGES) {
      render(
        <MemoryRouter>
          <Page />
        </MemoryRouter>,
      );
    }
    expect(requests).toEqual([]);
  });

  it("keep their words to about 60 characters a line and use the panel's token, not a color of their own", () => {
    render(
      <MemoryRouter>
        <ProfitAndLoss />
      </MemoryRouter>,
    );
    const panel = screen.getByRole("heading", { level: 2 }).parentElement;
    expect(panel?.className).toContain("bg-panel");
    expect(panel?.className).toContain("rounded-panel");
    expect(screen.getByText(PAGES[0].words).className).toContain("max-w-[60ch]");
  });
});

describe("the links to the pages", () => {
  it("are the four, in the order of the menu, at their own addresses", () => {
    expect(ACCOUNTING_LINKS).toEqual([
      { to: "/accounting/profit-and-loss", label: "Profit and loss" },
      { to: "/accounting/balance-sheet", label: "Balance sheet" },
      { to: "/accounting/journal", label: "Journal" },
      { to: "/accounting/aged-balances", label: "Aged balances" },
    ]);
  });
});
