# App shell and themes

Part of the Accountable spec. The summary and the index of every area are in [docs/spec.md](../spec.md). Requirement and decision numbers are shared across the whole spec. Signing in and the people who use the app are in [accounts.md](accounts.md), and the search box in the top bar is in [search.md](search.md).

## Decisions

- **11. The theme is remembered by the browser, not the database.** It's a display preference, not business data, so it lives in the browser's local storage. It needs no API, it's known before the page first draws so the screen never flashes the wrong mode, and `npm run seed` leaves it alone. It belongs to the browser, not to the person signed in: two people who share a browser share the theme, and the same person on another browser starts on System.
- **12. System is the default.** A browser that has never picked a theme follows the device's own light or dark setting, and keeps following it, until Light or Dark is chosen in the menu. This replaces the earlier rule that the app opened in light mode whatever the device was set to.

## Requirements

### General

- **G1** The app opens on the Dashboard. A top bar links to the five sections and shows which one is open. It also holds the search box (S1), "Add deal" (G8) and the button with your initials that opens your menu (G9).
- **G8** The top bar has an "Add deal" button on every page, which opens the deal form. A deal added through the deal form, from anywhere, takes the Deals table to the page it lands on (T8).
- **G2** Every change is saved to the database at once. It's still there after a browser refresh and after the app restarts, and everyone on the team sees it (decision 16).
- **G3** Fonts and every library are bundled, with nothing loaded from a CDN. Accountable needs an internet connection only to reach Supabase, for the data and for signing in. In local mode (decision 15) it works with no connection.
- **G4** Money is shown in US dollars with the currency, such as `$48,500`. Large totals on the dashboard can be shortened, such as `$1.2M`, with the full figure in a tooltip.
- **G5** Dates are shown as `Mar 4, 2026`. Timeline times are shown as `Mar 4, 2026, 2:30 PM`.
- **G6** The browser's console shows no errors or warnings during normal use, signed in or out.
- **G7** Every record name in a table, a timeline, a card or the search results links to that record's page.
- **G9** The right end of the top bar has a round button with your initials (AU7) on every page. Its tooltip and accessible label read "Your menu, signed in as Sam Rivera". Clicking it, or pressing Enter or Space on it, opens a menu: your name and email at the top, then "Theme" with three choices, Light, Dark and System, the current one checked, then "Sign out" (AU5). The arrow keys move through the menu, and Escape closes it and puts focus back on the button.
- **G10** Choosing a theme in the menu switches the whole app at once, with no reload, closes the menu, and keeps the page, its scroll position and any typed text as they were. Light and Dark fix the mode. System follows the device's setting, and when the device changes while the app is open, the app follows at once. A browser that has never chosen starts on System (decision 12). The choice is remembered (decision 11): it's still in place after a refresh, on every page, after signing out and in, and after the app restarts. The page draws in the right mode from the first frame, the sign-in screen included, with no flash of the other one. If the browser's storage is unavailable or holds something unexpected, the app uses System, with no error.
- **G11** Everything follows the mode: the top bar, the sign-in screen, panels, tables, cards, the pipeline board, forms, dialogs and confirmations, menus, the search results, pickers, tooltips, short confirmations, the loading placeholders, the charts and their tooltips, and the browser's own controls (scrollbars, native selects and date inputs).
