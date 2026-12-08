# Intent: dark mode

## Problem

Accountable only has a light mode, and some people prefer a dark screen.

## Proposed outcome

A dark mode with a toggle on every page, across every section.

## Constraints

- Light mode stays the default, and the app remembers the choice.
- Light mode looks exactly as it does today, apart from the toggle.
- Colors stay in one place, as tokens, with no scattered overrides.
- Text in dark mode meets the same contrast rules as spec.md.
- Charts, dialogs and messages follow the mode too.
- No new dependencies unless the plan makes the case for one.

## Decisions

- **The choice is remembered in the browser**, in localStorage, not in the database. It needs no API change, it's applied before the first paint so the page never flashes light, and `npm run seed` leaves it alone. It's per browser, which suits one person on one computer.
- **The toggle is a round icon button in the top bar**, just left of "Add deal": a moon in light mode, a sun in dark mode, with a tooltip and an accessible label ("Switch to dark mode", "Switch to light mode"). The top bar is on every page, so the toggle is too.
- **The dark look follows the brand skill**: page background `#04232E`, black panels and cards, Sea Mist `#CDD8DB` ink, and Sea Green and Marigold lightened for text. The rest of the dark tokens are derived from the brand and mockup B. There's no dark mockup: the dark look is approved by reviewing the screenshots in success criterion 3 before the merge.

## Not in this change

- Following the device's own dark mode setting.
- A layout for phones.

## Success criteria

1. npm run check passes.
2. A new end-to-end test proves that the toggle works and is remembered after a reload.
3. Screenshots of the dashboard and the pipeline in both modes are saved in docs/changes/dark-mode/.
