import type { MenuLink } from "../components/UserMenu";

/** The Accounting group in the menu, in the order of J25. It isn't a section of the top bar, which has room for nine. */
export const ACCOUNTING_LINKS: MenuLink[] = [
  { to: "/accounting/profit-and-loss", label: "Profit and loss" },
  { to: "/accounting/balance-sheet", label: "Balance sheet" },
  { to: "/accounting/journal", label: "Journal" },
  { to: "/accounting/aged-balances", label: "Aged balances" },
];
