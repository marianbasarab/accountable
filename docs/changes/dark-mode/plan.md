# Plan: dark mode

This plan builds the dark mode that `docs/spec.md` describes (decisions 9, 11 and 12, requirements G9 to G11, "Architecture", and "Surfaces and shape", "Colors" and "Layout of each screen" under "Visual design"), to meet `docs/changes/dark-mode/intent.md`. It adds no dependency and changes no backend code.

The work rests on one idea: every color the app draws comes from a token in `frontend/src/styles.css`. Tailwind v4 turns each `@theme` token into a CSS variable, and its utilities read the variable. So dark mode is a second set of values for the same variables under `html[data-theme="dark"]`, and no component needs to know which mode is on. Light mode stays the same because each light token keeps exactly today's value.

## Files that change

### Token names

Some of today's tokens are named after a color but are used for a role. Midnight, for example, is both the ink and the fill of the open section's pill, and those two uses split apart in dark mode. So the tokens that change with the mode get role names, and the brand colors that stay the same in both modes keep their brand names:

| Token | Light (today's value) | Dark | Replaces |
|---|---|---|---|
| `ink` | `#073B4C` | `#CDD8DB` | `text-midnight` where it's body ink, and the `body` color |
| `ink-muted` | `#5A7680` | `#8BA3AB` | `text-slate` (29 files, a mechanical rename) |
| `page` | `#F0F4F5` | `#04232E` | unchanged name |
| `panel` | `#FFFFFF` | `#000000` | `bg-white` on panels, cards, the table's heading row and the pipeline's figure boxes; the `panel` utility's `#fff` |
| `raised` | `#FFFFFF` | `#0B2E3A` | `bg-white` on dialogs, menus, pickers, tooltips (and their `fill-white` arrows), messages and a dragged card |
| `field` | `#FFFFFF` | `#000000` | `bg-white` on inputs, the search box, checkboxes and the selected part of a segmented control |
| `well` | `#F0F4F5` | `#0B222A` | unchanged name; grey boxes and loading placeholders |
| `ghost`, `ghost-hover` | `#E6EDEF`, `#DCE5E8` | `#12313B`, `#1A3E4A` | `hover:bg-[#DCE5E8]` in `Button.tsx` |
| `row-hover` | `#F5F8F9` | `#0A1D23` | `hover:bg-[#F5F8F9]` in `DataTable.tsx` |
| `divider`, `faint`, `icon-bg`, `input-line`, `checkbox-line` | today's values | `#17323C`, `#0B1E24`, `#0F2A33`, `#2B4752`, `#5F7C86` | unchanged names |
| `overlay` | Midnight at 30% | black at 60% | `bg-midnight/30` in the three dialogs |
| `focus` | `#118AB2` | `#5CC0E0` | the Cerulean focus outline |
| `{hue}-ink` (sea-green, marigold, coral, cerulean, raspberry) | today's darker shades | `#5BE6C0`, `#FFD37A`, `#FAAB92`, `#5CC0E0`, `#F67C98` | unchanged names; "ink" already means the text shade |
| `{hue}-tint` and `raspberry-tint-hover` | today's values, `#FBD3DD` | the color at 16% over black (worked out once, written as hex) | `hover:bg-[#FBD3DD]` in `Record.tsx` |
| `stage-{id}`, `stage-{id}-tint`, `stage-{id}-ink` for the six stages | today's values from `stages.ts` | as the spec's stage table (New `#CDD8DB`, Lost `#6B8790` with `#9AAFB6` text, the rest as their hues) | the hex values in `stages.ts` |
| `shadow-panel`, `shadow-card`, `shadow-lifted`, new `shadow-tile` | today's values | the same shapes in black | `shadow-[0_1px_2px_rgba(7,59,76,0.06)]` in `PipelinePage.tsx` |

`midnight`, `sea-green`, `marigold`, `coral`, `cerulean`, `raspberry`, `sea-mist` and `white` keep their names and values in both modes, for solid fills and the text on them: the primary button (Sea Green, Midnight text), the Delete button (Raspberry, white text), the open section's pill (Midnight, white text, Sea Green icon), chart lines and bars, and the logo.

### Frontend (`frontend/`)

| File | Change |
|---|---|
| `index.html` | (1) A few lines of inline script in `<head>`, before anything else loads: read `accountable-theme` from local storage inside `try`, set `data-theme` on `<html>` to `dark` if it says `dark` and `light` otherwise. (2) `<link rel="stylesheet" href="/src/styles.css">` in `<head>`, so the stylesheet blocks the first frame in development too (Risks, item 4). |
| `src/main.tsx` | Drop `import './styles.css'`, now linked from `index.html`. |
| `src/styles.css` | The token table above: light values in `@theme` (unchanged ones as they are, new ones at today's hard-coded values), dark values in one `html[data-theme='dark']` block in the same file. `color-scheme: light` and `dark` on `html` to match the mode. `body` ink and the `panel` utility read the tokens. Focus outline reads `focus`. |
| `src/lib/theme.ts` | New. `THEME_KEY = 'accountable-theme'`, `type Theme = 'light' \| 'dark'`, `readStoredTheme()` (light unless storage says `dark`; light if storage throws), `currentTheme()` (from `<html>`), `setTheme(theme)` (sets the attribute, then saves, ignoring a storage error), and `useTheme()` (a small hook returning the mode and a `toggle`). |
| `src/components/ThemeToggle.tsx` | New. The round icon button (G9): lucide `Moon` in light mode and `Sun` in dark, a Radix tooltip and `aria-label` of "Switch to dark mode" or "Switch to light mode". A plain `<button>`, so Enter and Space work with no extra code. Ghost style, the same height as "Add deal". |
| `src/components/TopBar.tsx` | Puts `ThemeToggle` just left of "Add deal". The logo's `#06D6A0` and `#073B4C` become `var(--color-sea-green)` and `var(--color-midnight)`. Nav links use `text-ink` (the open pill stays `bg-midnight text-white`). |
| `src/App.tsx` | The Sonner `Toaster`'s style: `background: var(--color-raised)`, `color: var(--color-ink)`, in place of `#073B4C`. |
| `src/lib/stages.ts` | Each stage and status's `color`, `tint` and `ink` become `var(--color-stage-…)` and `var(--color-{hue}…)` strings, so `Chip`, `Column`, `PipelinePage`, `PipelineBar` and `Funnel` follow the mode with no change to how they use them. |
| `src/features/dashboard/RevenuePanel.tsx`, `DealsWonChart.tsx`, `chartParts.tsx` | Every hex in the Recharts props becomes a `var(--color-…)` string: the line and its gradient (`sea-green`), the dot fill (`panel`), the hover line and band (`divider`, `well`), the bars (`cerulean`), axis labels (`ink-muted`), the best month's label (`ink`), gridlines (`divider`). The chart tooltips sit on `raised`. |
| `src/features/dashboard/PipelineBar.tsx`, `src/components/Money.tsx` | Tooltip `bg-white` and `fill-white` arrow become `raised`. |
| `src/features/pipeline/DealCard.tsx`, `Column.tsx`, `PipelinePage.tsx` | Cards on `panel`, a dragged card on `raised` with `shadow-lifted`. The column's "Add deal" `bg-white/60` and drop highlight `bg-white/30` become `bg-panel/60` and `bg-panel/30`. Figure boxes on `panel` with `shadow-tile`. Skeletons on `panel` at 60 and 70%. |
| `src/features/contacts/ContactsPage.tsx`, `src/components/Field.tsx` | The status filter and segmented controls: background on `field`, selected part on `raised` (light: white, as today), text in `ink`. |
| `src/components/Button.tsx` | Ghost and quiet buttons use `ink` and `ghost-hover`. Primary keeps `text-midnight` on Sea Green. |
| `src/components/DataTable.tsx` | Search box on `field`, heading row on `panel`, row hover on `row-hover`. |
| `src/components/Modal.tsx`, `ConfirmDelete.tsx`, `Timeline.tsx` | Overlay `bg-overlay`; dialog content on `raised`; the follow-up checkbox on `field`. |
| `src/components/Record.tsx` | Delete's hover uses `raspberry-tint-hover`. |
| `src/components/Panel.tsx`, `RecordPicker.tsx`, `States.tsx` | `panel`, `raised` (the picker's list) and `well` (placeholders); the "white panel" comment becomes "panel". |
| The 29 files that use `text-slate` | `text-ink-muted`, by search and replace. The files with `text-midnight` as ink get `text-ink`. Nothing else in them changes. |
| `src/lib/theme.test.ts`, `src/components/ThemeToggle.test.tsx`, `src/styles.test.ts`, `src/tokens.test.ts` | New tests (Proof). |
| `src/components/TopBar.test.tsx`, `src/lib/stages.test.ts` | Updated tests (Proof). |

### End-to-end (`e2e/`)

| File | Change |
|---|---|
| `theme.spec.ts` | New. The toggle, remembering the choice, the first frame and dark mode on every screen (Proof). |
| `helpers.ts` | `useDarkMode(page)`: an init script that puts `dark` in local storage before the page loads, for tests that start in dark mode. |
| `mockup.spec.ts` | Also writes `dashboard-dark.png` and `pipeline-dark.png` to `test-results/mockup/`. |
| `light-baseline.spec.ts` | Temporary, never committed (listed in `.git/info/exclude`, deleted in phase 4). Pixel comparisons of light mode against screenshots taken before any change (Risks, item 1). |

### Docs

| File | Change |
|---|---|
| `docs/changes/dark-mode/dashboard-light.png`, `dashboard-dark.png`, `pipeline-light.png`, `pipeline-dark.png` | New. Copied from `test-results/mockup/` in phase 4 (success criterion 3). |
| `docs/spec.md` | Already describes dark mode. Two small additions in phase 4: the stylesheet is linked from `index.html`, and the token table's role names, in "Architecture". |
| `docs/STATUS.md` | A "Dark mode" section, updated at the end of each phase. |

## Order of work

Each phase ends with `npm run check` passing and `docs/STATUS.md` updated.

### Phase 0: Light baseline

Before any code changes, write `e2e/light-baseline.spec.ts` and run it with `--update-snapshots`. It takes full-page screenshots at 1440 by 900 of: the dashboard, each table, each record page, the contacts table filtered to Customers, the pipeline, the deal form open, a delete confirmation, the activity form with the contact picker open, a money tooltip on the dashboard, a "Deal saved" message, a hovered table row, a focused input, and "Page not found". The data and the date are fixed by the end-to-end setup, so the screenshots repeat exactly. Run it twice to prove that.

### Phase 1: Tokens, light mode only

The aim is no visible change at all.

1. Add the new tokens to `@theme` at today's values, the stage tokens included.
2. Move every hard-coded color into a token, file by file, as in "Files that change": `stages.ts`, the charts, the logo, the toaster, every `bg-white`, `fill-white`, `bg-[#…]` and `rgba(…)`.
3. Rename `text-slate` to `text-ink-muted` and `text-midnight` (as ink) to `text-ink`.
4. Move the stylesheet link to `index.html`.
5. Add `src/tokens.test.ts`, which fails on any color left outside `styles.css`, and update `stages.test.ts`.
6. Check the two technical unknowns here, before building on them: Recharts with `var()` colors (Risks, item 3), and Tailwind emitting the tokens that only TypeScript uses (Risks, item 5).
7. Run `light-baseline.spec.ts`: every screenshot must match pixel for pixel.

### Phase 2: The mode and the toggle

1. Add `src/lib/theme.ts` and the inline script in `index.html`.
2. Add `ThemeToggle` to the top bar.
3. Add a first `html[data-theme='dark']` block with only `page`, `panel`, `raised` and `ink`, enough to see the switch work.
4. Write `theme.test.ts`, `ThemeToggle.test.tsx`, the `TopBar.test.tsx` update, and the toggle and memory tests in `e2e/theme.spec.ts`.
5. Run `light-baseline.spec.ts` with the toggle masked: everything else must still match. "Add deal" must not move, since the right-hand group is aligned right.

### Phase 3: The dark palette

1. Fill in the whole dark block from the token table: inks, surfaces, the text shades, tints, stage colors, shadows, overlay, focus and `color-scheme`.
2. Add `src/styles.test.ts`, which checks every contrast pair the spec promises, straight from the CSS. It also checks that the light values are still today's.
3. Add the rest of `e2e/theme.spec.ts`: every screen in dark mode, the floating elements on `raised`, the fixed fills unchanged, and no console errors.
4. Walk every screen in dark mode in Chrome and fix by eye what the numbers miss: the tinted pipeline columns, chips on tints, the revenue gradient on black, the picker over a dialog, focus outlines and native selects and date inputs.

### Phase 4: Proof and handover

1. Add the dark screenshots to `mockup.spec.ts`.
2. Copy the four screenshots into `docs/changes/dark-mode/` and compare light with `docs/mockups/mockup-b.png`.
3. Do the checks by hand (Proof).
4. Run `light-baseline.spec.ts` one last time (toggle masked), then delete it and its snapshots.
5. Make the two small spec additions, update `docs/STATUS.md`, and run `npm run check`.

## Risks

1. **Light mode drifts while colors move into tokens.** About 40 files change, and one wrong token (`ink` where `midnight` was meant, `panel` where `raised` was) changes light mode by a shade nobody notices in review. Mitigation: every new light token takes exactly today's value, and the phase 0 pixel baseline must match at the end of phases 1, 2 and 4. `styles.test.ts` also pins the light values.
2. **Midnight has two roles.** As ink it becomes Sea Mist in dark mode. As the text on Sea Green or the open pill it must stay Midnight, because Sea Mist on Sea Green is unreadable. A blind search and replace would break the primary button in dark mode. Mitigation: rename `text-midnight` to `text-ink` one use at a time, not by search and replace; keep `text-midnight` on solid fills. `theme.spec.ts` checks the color of the "Add deal" text in dark mode.
3. **Recharts and CSS variables.** Recharts writes colors as SVG attributes (`stroke`, `fill`, `stop-color`). Chrome resolves `var()` in SVG presentation attributes, but this is checked in phase 1, on the real charts, before anything depends on it. Fallback: a `useTokenColors()` hook in `src/lib/theme.ts` that reads the computed values with `getComputedStyle` and re-reads them when the mode changes. The values still come only from `styles.css`.
4. **A light flash before dark in development.** The inline script sets the mode before the first frame, but `npm run dev` (the documented way to run the app) has Vite inject `styles.css` from JavaScript. So the page would draw unstyled, white, for a moment before going dark. Linking the stylesheet from `index.html` makes Vite serve it as a render-blocking `<link>` in development and in a build. `theme.spec.ts` proves it by holding back the app's script and checking the page's background before the app runs.
5. **Tailwind may leave out tokens that no class uses.** Tailwind v4 can skip theme variables that no utility class in the source uses. The stage tokens and the chart colors are only used as `var(--color-…)` strings in TypeScript, so they could be missing from the built CSS. Mitigation: check in phase 1. If they're missing, mark the theme `@theme static`, which emits every token, or put the TypeScript-only tokens in a plain `:root` block in the same file.
6. **The dark block must beat Tailwind's defaults.** Tailwind writes `@theme` tokens on `:root` inside `@layer theme`. The dark block goes in `@layer base` with the selector `html[data-theme='dark']`, a later layer with higher specificity, so it wins without `!important`. `styles.test.ts` reads the file, and `theme.spec.ts` reads computed colors in the browser, so a block that doesn't apply fails a test.
7. **Third-party styles that bring their own light colors.** Sonner styles its messages white with a border by default. The toaster's inline style replaces the background and ink, and the dark e2e test checks a message's computed background. Radix and cmdk bring no colors. Native selects, date inputs and scrollbars follow `color-scheme`.
8. **Colors the spec doesn't give.** The spec fixes the inks, surfaces, text shades and stage colors. The ghost button, row hover, input lines, icon backgrounds and the faint fills are picked in this plan. `styles.test.ts` checks the ink on each of them, and phase 3 checks them by eye.
9. **Storage that throws or holds junk.** Local storage can be blocked, or hold a stale value. Both the inline script and `theme.ts` read inside `try` and fall back to light. A failed save still switches the mode for the visit, with no console error, so G6 holds. Unit tests cover each case.
10. **The key could drift between the inline script and `theme.ts`.** The inline script can't import `THEME_KEY`, so the key is written twice. `theme.test.ts` reads `index.html` (as a `?raw` import) and checks that it holds `THEME_KEY`.
11. **Existing end-to-end tests.** Each Playwright test starts with empty storage, so it runs in light mode as before. Dark mode is tested on purpose in `theme.spec.ts`.

## Proof

### Unit tests (Vitest, beside the files they test in `frontend/src/`)

**`lib/theme.test.ts`**

- With nothing stored, `readStoredTheme()` is `light`.
- With `dark` stored, it's `dark`.
- With `light`, `purple` or an empty string stored, it's `light`.
- When `localStorage.getItem` throws, it's `light` and nothing is logged.
- `setTheme('dark')` sets `data-theme="dark"` on `<html>` and saves `dark` under `accountable-theme`; `setTheme('light')` does the reverse.
- When `localStorage.setItem` throws, `setTheme` still sets the attribute and logs nothing.
- `currentTheme()` reads the attribute, and is `light` when it's missing.
- `useTheme().toggle` flips the mode and re-renders with the new one.
- `index.html` holds `THEME_KEY`, and its script sets `data-theme`.

**`components/ThemeToggle.test.tsx`**

- In light mode it shows the moon, labelled "Switch to dark mode".
- Clicking it puts `<html>` in dark mode, saves `dark`, and the label becomes "Switch to light mode" with the sun.
- Enter and Space on the focused button each switch the mode.
- When the page starts in dark mode, it shows the sun.
- The tooltip shows the same words as the label.

**`components/TopBar.test.tsx`** (updated)

- The toggle is in the top bar, just before "Add deal".
- The open section's pill is unchanged.

**`lib/stages.test.ts`** (updated)

- Every stage and status color, tint and ink is a `var(--color-…)` reference, and each name exists in `styles.css`.

**`tokens.test.ts`** (new): a guard that keeps colors in one place. It reads every `.ts` and `.tsx` file under `src/`, except tests, with `import.meta.glob(..., { query: '?raw' })`, and fails on:

- a hex color, `rgb(` or `rgba(`;
- `bg-white`, `fill-white` or `bg-black`;
- an arbitrary color class such as `bg-[#…]` or `shadow-[…rgba…]`;
- Tailwind's `dark:` variant;
- a `var(--color-…)` naming a token that `styles.css` doesn't define.

`text-white` is allowed, for white text on the spec's solid fills.

**`styles.test.ts`** (new): reads `styles.css` as raw text and parses the `@theme` block and the dark block. It checks:

- Every mode-dependent token has a dark value, and the dark block names no token that light doesn't have.
- The light values equal today's values, a pinned list, which guards "light mode looks exactly as it does today".
- In dark mode, `ink` and `ink-muted` are at least 4.5:1 on `page`, `panel`, `raised`, `well`, `field` and `ghost`.
- In dark mode, each `{hue}-ink` and `stage-{id}-ink` is at least 4.5:1 on `panel`, `raised` and `well`, and at least 7:1 on its own tint (spec, "Colors").
- White on Cerulean and Raspberry is the spec's 3.96:1 and 3.62:1, unchanged in both modes (decision 9), and Midnight on Sea Green is at least 4.5:1.
- `focus` is at least 3:1 on `page`, `panel` and `raised` in both modes.

The contrast function (WCAG relative luminance) lives in the test file, so the app ships no code only tests use.

### End-to-end tests (Playwright in Google Chrome, `e2e/theme.spec.ts`)

Each test runs with the existing fixtures, so any console error or warning fails it (G6).

1. **A fresh browser opens in light mode.**
   - `<html>` has `data-theme="light"`, and the page background is `rgb(240, 244, 245)`.
   - The toggle reads "Switch to dark mode".
2. **The toggle switches the whole app and is remembered after a reload** (success criterion 2).
   - On the dashboard, click the toggle: `data-theme="dark"`, the page background is `rgb(4, 35, 46)`, a panel is `rgb(0, 0, 0)` and the label reads "Switch to light mode".
   - Reload: still dark.
   - Visit each section from the top bar: still dark.
   - Click the toggle again and reload: light.
3. **The keyboard works.** Tab to the toggle, press Enter: dark. Press Space: light.
4. **Switching keeps what's on the page.** On Contacts, type "smith" in the search, scroll down and switch modes: the search text, the filtered rows and the scroll position are unchanged.
5. **No flash on load.**
   - With `dark` stored, hold back the request for `src/main.tsx` with `page.route`.
   - Load `/`, then read `data-theme` and the page's background before the app runs: `dark` and `rgb(4, 35, 46)`.
   - Then let the request through.
6. **Unexpected storage opens light.** With `purple` stored by an init script, the app opens in light mode with no console error.
7. **Dark mode on every screen.** With dark stored, visit the dashboard, each table, each record page, the pipeline and "Page not found".
   - On each: the page and panel colors, and the body ink `rgb(205, 216, 219)`.
   - Open the deal form, a delete confirmation, the contact picker in the activity form, a money tooltip and a "Deal saved" message: each has the raised background `rgb(11, 46, 58)`.
   - The fixed fills haven't changed: "Add deal" is Sea Green with Midnight text, and the open section's pill is Midnight with white text.
   - The revenue line's computed stroke is `rgb(6, 214, 160)`.
8. **The pipeline in dark mode.** Drag a card to another column. It moves and saves as in light mode, with the dragged card on the raised background.

`mockup.spec.ts` also writes `dashboard-dark.png` and `pipeline-dark.png` next to the light ones, for success criterion 3 and for comparing by eye.

### Light mode unchanged (phase 0 to phase 4, temporary)

`e2e/light-baseline.spec.ts` compares the screens and floating elements listed in phase 0 with the screenshots taken before any change, with zero pixels allowed to differ (`maxDiffPixels: 0`). The toggle is masked from phase 2 on. It must pass at the end of phases 1, 2 and 4 before it's deleted.

### Checks by hand (phase 4, Google Chrome)

- Use the app end to end in dark mode as a salesperson would: add, edit and delete in each table; drag deals on the board; log an activity and tick off a follow-up; check every screen and dialog by eye.
- Switch modes on each screen.
- Close and reopen the browser, and restart `npm run dev`: the mode is kept.
- Run `npm run seed`: the mode is kept.
- With dark chosen, reload with the cache disabled and watch for a light flash.
- Compare the light screenshots with `docs/mockups/mockup-b.png`.
- Keep the console open throughout: no errors or warnings in either mode.

### Success criteria from the intent

| Criterion | Met by |
|---|---|
| 1. `npm run check` passes | the end of every phase, and phase 4 |
| 2. An end-to-end test proves the toggle works and is remembered after a reload | `theme.spec.ts`, test 2 (with 1, 3, 5 and 6 around it) |
| 3. Screenshots of the dashboard and the pipeline in both modes in `docs/changes/dark-mode/` | `mockup.spec.ts`, copied in phase 4 |
| Constraint: light mode looks exactly as today, apart from the toggle | `light-baseline.spec.ts` and the pinned light values in `styles.test.ts` |
| Constraint: colors in one place, as tokens | `tokens.test.ts` |
| Constraint: dark text meets the spec's contrast rules | `styles.test.ts` |
| Constraint: charts, dialogs and messages follow the mode | `theme.spec.ts`, test 7 |
| Constraint: no new dependencies | `package.json` unchanged |
