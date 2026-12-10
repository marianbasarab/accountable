# Visual design

Part of the Accountable spec. The summary and the index of every area are in [docs/spec.md](../spec.md). Decision numbers are shared across the whole spec.

## Decisions

- **9. White text on Cerulean and Raspberry only at 14px semibold or larger.** It's below the usual contrast target for small text (3.96:1 and 3.62:1 against 4.5:1), so small labels use tinted chips with dark text instead (see "Colors"). It holds in both modes, as the solid fills are the same in each.

## Visual design

The brand skill takes priority over anything here. There are two modes, light and dark, and the System theme shows whichever one the device is set to (G10). The two modes share every layout, size, font and shape below and differ only in color.

### Chosen mockup

Mockup B, "Top bar and stage tints": `docs/mockups/mockup-b.html`, with its screenshot in `docs/mockups/mockup-b.png`. The app follows its layout and styles. The mockup is light, and light mode matches it; dark mode keeps its layout with the dark colors below. `e2e/mockup.spec.ts` writes screenshots of the dashboard and pipeline in both modes to `test-results/mockup/` to compare by eye.

What it brings:

- A floating white top bar instead of a sidebar, which gives the dashboard and the six pipeline columns the full width of the screen.
- A large revenue panel at the top of the dashboard: revenue won in the last 12 months as a large figure with the line chart beside it, and open pipeline, expected revenue and win rate beside the figure.
- Pipeline columns tinted in their stage's color, so the stages read at a glance, and a probability bar on each open card.

Where the mockup and this spec differ, this spec wins:

- The mockup's "Search records" box is only a picture. In the app it finds organizations, contacts and deals by name (S1 to S6), and each table keeps its own search too (T1). The top bar also has the initials button at its right end (G9), which the mockup doesn't show.
- The mockup shows 5 entries in recent activity; the app shows 10 (DB7).
- The mockup loads its fonts from Google Fonts; the app bundles them (G3).
- The mockup's charts show their hover text with the browser's plain tooltip; the app uses styled tooltips (DB9).

### Surfaces and shape

- Light mode: page background `#F0F4F5`, white panels and cards.
- Dark mode, from the brand: page background `#04232E`, black (`#000000`) panels and cards. Things that float above a panel (dialogs, menus, the search results, tooltips, short confirmations and a card being dragged) use a raised surface, `#0B2E3A`, so their edge shows without an outline. A picker's list opens over a dialog, so it sits a step higher, on `#12313B`. Dialogs dim the page behind them with Midnight at 30% in light mode and black at 60% in dark mode.
- Panels and cards are rounded (16px for panels, 12px for cards, 8px for inputs and buttons) with no outline. In light mode a soft shadow (`0 1px 2px rgba(7,59,76,0.06), 0 4px 16px rgba(7,59,76,0.06)`) lifts them off the page. In dark mode the shadows are black and barely show, so panels stand out by being darker than the page.
- No border on one edge of a panel and no line across the top of the page. Rows in a table are separated by spacing and a light row tint on hover rather than heavy lines; a faint divider (`#E3EAEC`, `#17323C` in dark mode) is allowed between rows.
- Gradients are used sparingly, at most a faint fill under the revenue line.
- Content is laid out on a 12-column grid with 24px gaps, below the top bar, for screens from 1280px to 1920px wide.

### Typography

- Instrument Sans for headings and body: page titles 28px semibold, panel titles 18px semibold, body and tables 14px regular, labels and captions 12px medium.
- JetBrains Mono, with tabular figures, for money, counts, percentages and dates in tables, tiles and cards, so columns of figures line up.
- Instrument Serif for one accent only, such as the date line under the dashboard title. Never for labels or figures.

### Colors

The brand colors fill buttons, chips' markers, chart lines and bars, stage markers and probability bars the same way in both modes:

| Role | Color | Text on it |
|---|---|---|
| Primary action, Won, positive figures | Sea Green `#06D6A0` | Midnight |
| Secondary | Marigold `#FFC145` | Midnight |
| Tertiary | Coral `#F78C6B` | Midnight |
| Information | Cerulean `#118AB2` | white |
| Late, overdue, delete | Raspberry `#EF476F` | white |

Ink, the color of text, changes with the mode. Each dark mode ink is at least 4.5:1 on every dark surface: the page, black panels, the raised surface and the grey boxes.

| Role | Light mode | Dark mode |
|---|---|---|
| Ink | Midnight `#073B4C` | Sea Mist `#CDD8DB` (11.2:1 on the page, 14.4:1 on black) |
| Secondary ink | Slate `#5A7680` (4.8:1 on white) | `#8BA3AB` (5.4:1 on the raised surface, 7.9:1 on black) |

The bright brand colors don't work as text on light backgrounds, and the brand asks for them lightened on dark ones. For text and icons in those hues, use the shade for the mode:

| Base | Light mode: darker shade | Dark mode: lighter shade |
|---|---|---|
| Sea Green | `#047A5C` | `#5BE6C0` |
| Marigold | `#8F5F00` | `#FFD37A` |
| Coral | `#B5482A` | `#FAAB92` |
| Cerulean | `#0E7699` | `#5CC0E0` |
| Raspberry | `#B8183F` | `#F67C98` |

Chips (status, stage, Late) use a tint of their color as the background with the mode's text shade on it: a light tint in light mode, and in dark mode a dark tint, the color at 16% over black (for example `#01221A` for Sea Green, `#260B12` for Raspberry), each at least 7:1 with its shade. Solid fills with white text, such as the Delete button, are 14px semibold or larger in both modes (decision 9). The open section's Midnight pill with white text and a Sea Green icon is the same in both modes. The focus outline is Cerulean in light mode and the lighter Cerulean shade in dark mode.

**Stage colors**, used on chips, board columns and charts, so a stage looks the same everywhere:

| Stage | Color |
|---|---|
| New | Light mode: Sea Mist, darkened to `#A9BCC2` as in the mockup, as plain Sea Mist `#CDD8DB` is too faint on white and on its tint. Dark mode: plain Sea Mist |
| Qualified | Cerulean |
| Proposal | Marigold |
| Negotiation | Coral |
| Won | Sea Green |
| Lost | Slate, muted; in dark mode `#6B8790`, as Slate is too dim on black, with `#9AAFB6` as its text shade |

A board column's tint and a stage chip's background are the stage's tint for the mode, as for chips above.

Raspberry is kept for late deals, overdue follow-ups and deleting, so it always means "needs attention".

**Contact status colors**: Lead Marigold, Qualified Cerulean, Customer Sea Green.

**Charts**: revenue won is a Sea Green line; the last part of the line, the month in progress, is dashed; deals won are Cerulean bars with rounded tops; the pipeline and funnel use the stage colors. Gridlines are faint, axes carry plain labels, and every series is named. In dark mode the lines, bars and stage colors stay the same; gridlines use the divider color, axis labels the secondary ink, the hover band the grey-box color, the line's dots are filled with the panel color, and tooltips sit on the raised surface with the mode's ink.

### Layout of each screen

- **Top bar**: a panel (white, or black in dark mode) floating 16px from the edges of the window, 64px high. The Accountable logo and name on the left, then the five sections as pill-shaped links with an icon and a label. The open section is a Midnight pill with white text and a Sea Green icon. On the right, in order: the search box (S1), "Add deal" and the initials button (G9). The search box is a rounded input in the field color, 36px high with an 8px radius, a search icon and the placeholder in secondary ink. It takes the space left over, from 200px to 320px wide, so the top bar fits a 1280px screen. The initials button is a 36px circle in Sea Green with the initials in Midnight, 14px semibold, the same in both modes. The menu opens under it, right-aligned, on the raised surface: the name in ink and the email in secondary ink at the top, then the theme choices with a sun, a moon and a monitor icon and a check beside the current one, then "Sign out". Faint dividers separate the three parts. The search results open under the search box on the raised surface, 400px wide: each group's name is a 12px medium label in secondary ink, and the highlighted result has the row tint.
- **Page header**: the page title, with a short accent in Instrument Serif italic beside it (the date on the dashboard, "25 open deals" on the pipeline). The page's main action on the right ("Add contact"), with the search box and filters on a row beneath it.
- **Dashboard**: first, a full-width revenue panel: on the left, "Revenue won, last 12 months" as a large figure with its number of deals, and the open pipeline, expected revenue and win rate in small grey boxes beneath it; on the right, the line chart. Then follow-ups on the left (5 of 12 columns, as tall as the two panels beside it), with deals won and the open pipeline bar stacked on the right. Then the sales funnel and recent activity side by side. The follow-ups panel sits high on the page, as it's what the salesperson acts on.
- **Record pages**: a header panel with the name, its chips and Edit and Delete; a left column with details and linked records, the details ending with "Added by" and "Last changed by" (AU8), labels in secondary ink and each name followed by its date; a right column, wider, with "Log activity" and the timeline. In a timeline, and in the dashboard's recent activity, each entry's date and time is followed by a middle dot and the name of who added it, in secondary ink, such as "Mar 4, 2026, 2:30 PM · Sam Rivera".
- **Pipeline**: the board's figures (open value, expected revenue, open deals and late deals, the last in a Raspberry tint) as small white boxes on the right of the header, then six columns of equal width. Each column is a rounded panel with a light tint of its stage color, with its stage marker, name, count, total and expected revenue at the top and an "Add deal" button. Open cards show a thin probability bar in the stage color. A dragged card lifts with a stronger shadow, and the place it will land is shown as a gap.
- **Sign-in screen**: no top bar. The page background, with one panel centered on it, 400px wide with 32px of padding: the Accountable logo and name at the top, then "Sign in" as the page title (28px semibold), the Email and Password fields at full width, and the "Sign in" button at full width in Sea Green with Midnight text. A wrong password or an unreachable service shows its message above the button in the Raspberry text shade, and an ended session shows its message (AU4) at the top of the panel in a Cerulean tint. The line about getting an account sits under the button in 12px secondary ink. In local mode, a Cerulean-tinted box under the title names the stand-in people and their password, in JetBrains Mono. The screen follows the theme like every other page (G10, G11).

### States

- Loading: grey placeholder shapes in the layout of the content, not a spinner in the middle of the page.
- Empty: a short plain sentence and, where it makes sense, the button to add the first record.
- Errors: a message in the panel that failed ("Couldn't load deals. Try again.") with a retry button. Form errors show under their field.
- The grey boxes use the well color: `#F0F4F5` in light mode, `#0B222A` in dark mode. Loading placeholders use the ghost color: `#E6EDEF` in light mode, `#12313B` in dark mode.
- Focus is visible on every control, and every action can be done with the keyboard except dragging on the board, where editing the deal's stage in its form does the same job.

### Tone

Plain business English, short labels, no jargon and no exclamation marks. Buttons say what they do ("Save deal", "Delete organization"). Messages say what happened ("Deal moved to Won"). Money always has its currency.
