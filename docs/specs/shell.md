# App shell and modes

Part of the Accountable spec. The summary and the index of every area are in [docs/spec.md](../spec.md). Requirement and decision numbers are shared across the whole spec.

## Decisions

- **11. The mode is remembered by the browser, not the database.** It's a display preference, not business data, so it lives in the browser's local storage. It needs no API, it's known before the page first draws so the screen never flashes light, and `npm run seed` leaves it alone. Another browser on the same computer starts in light mode.
- **12. Light mode is the default, and the device's setting is ignored.** The app opens in light mode until dark is chosen, whatever the computer's own dark mode is set to. Following the device can come later.

## Requirements

### General

- **G1** The app opens on the Dashboard. A top bar links to the five sections and shows which one is open.
- **G8** The top bar has an "Add deal" button on every page, which opens the deal form. A deal added through the deal form, from anywhere, takes the Deals table to the page it lands on (T8).
- **G2** Every change is saved to the database at once. It's still there after a browser refresh and after the app restarts.
- **G3** The app works with no internet connection: fonts and every library are bundled, with nothing loaded from a CDN.
- **G4** Money is shown in US dollars with the currency, such as `$48,500`. Large totals on the dashboard can be shortened, such as `$1.2M`, with the full figure in a tooltip.
- **G5** Dates are shown as `Mar 4, 2026`. Timeline times are shown as `Mar 4, 2026, 2:30 PM`.
- **G6** The browser's console shows no errors or warnings during normal use.
- **G7** Every record name in a table, a timeline or a card links to that record's page.
- **G9** The top bar has a mode toggle on every page: a round icon button just left of "Add deal", showing a moon in light mode and a sun in dark mode. Its tooltip and accessible label say what it does: "Switch to dark mode" or "Switch to light mode". Clicking it, or pressing Enter or Space on it, switches the whole app at once, with no reload, and keeps the page, its scroll position and any typed text as they were.
- **G10** The app opens in light mode (decision 12). The chosen mode is remembered (decision 11): it's still in place after a refresh, on every page, and after the app restarts. The page draws in the remembered mode from the first frame, with no flash of the other one. If the browser's storage is unavailable or holds something unexpected, the app opens in light mode with no error.
- **G11** Everything follows the mode: the top bar, panels, tables, cards, the pipeline board, forms, dialogs and confirmations, menus, pickers, tooltips, short confirmations, the loading placeholders, the charts and their tooltips, and the browser's own controls (scrollbars, native selects and date inputs).
