import type { ReactNode } from "react";
import { Link, Outlet, useLocation } from "react-router";
import { Toaster } from "sonner";

import { formatDate } from "../lib/dates";
import { useToday } from "../lib/useToday";
import { ConnectionMessage } from "./ConnectionMessage";
import { UserMenu, type MenuLink } from "./UserMenu";

/** A section of the app, as the top bar links to it. Its icon is 17px, as Icon draws its own. */
export type Section = { to: string; label: string; icon: ReactNode };

/** Whether an address is a section's own or below it, such as /deals/7 for Deals. The Dashboard's is only its own. */
function isWithin(path: string, to: string) {
  return to === "/" ? path === "/" : path === to || path.startsWith(`${to}/`);
}

/**
 * The top bar and the page under it. The sections, the search box and what sits in the
 * bottom-right corner, the Copilot's button, come from App.tsx, because they know about each
 * area. Below 1792px wide the links drop their icons and close up, so ten sections fit at
 * every width from 1280px, even beside the widest date (N1). The Accounting pages are in the
 * menu, not here, since the bar has no room for an eleventh (J25).
 *
 * One section is current at a time: the one with the longest address that holds the page's, so
 * /invoices/paid marks Paid invoices and not Invoices, and /invoices/12 marks Invoices (N1).
 */
export function Shell({
  sections,
  search,
  accountingLinks,
  corner,
}: {
  sections: Section[];
  search: ReactNode;
  accountingLinks: MenuLink[];
  corner: ReactNode;
}) {
  const today = useToday();
  const { pathname } = useLocation();
  const current = sections
    .filter(({ to }) => isWithin(pathname, to))
    .reduce<Section | null>((best, one) => (best === null || one.to.length > best.to.length ? one : best), null);
  return (
    <div className="flex min-h-screen flex-col">
      <header className="mx-5 mt-3 flex h-14 flex-none items-center gap-5 rounded-panel bg-panel pr-[18px] pl-5 min-[1792px]:gap-7">
        <div className="text-[19px] leading-6 font-semibold">Accountable</div>
        <nav aria-label="Sections" className="flex gap-0.5">
          {sections.map(({ to, label, icon }) => (
            <Link
              key={to}
              to={to}
              aria-current={current?.to === to ? "page" : undefined}
              className={`flex h-9 items-center gap-[7px] rounded-control px-1.5 font-medium min-[1792px]:px-3 ${
                current?.to === to ? "bg-sea-green font-semibold text-midnight" : "hover:bg-page"
              }`}
            >
              <span className="contents max-[1792px]:hidden">{icon}</span>
              {label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-3">
          {search}
          <span className="num text-[13px] whitespace-nowrap text-muted">{formatDate(today)}</span>
          <UserMenu accountingLinks={accountingLinks} />
        </div>
      </header>
      <ConnectionMessage />
      {/* The room at the bottom lets the last row of any page scroll clear of the corner's button.
          A page that fills the window, such as the Pipeline, scrolls inside itself and takes none. */}
      <main className="flex min-h-0 flex-1 flex-col pb-24 has-[[data-fills-window]]:pb-0">
        <Outlet />
      </main>
      {corner}
      <Toaster position="bottom-center" toastOptions={{ className: "font-sans" }} />
    </div>
  );
}
