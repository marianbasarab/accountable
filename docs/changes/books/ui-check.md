# ui-check: the Accounting pages

Checked on a temporary database with the sample data, signed in as Alex Rivera, at 1280px wide, in light and dark mode: the four Accounting pages, the `/accounting` redirect, the open user menu and an unknown `/accounting/nope` address. The 1440px width wasn't checked.

## Broken

None.

## Off-brand

None.

## Nits

1. All four pages, light: the "Coming soon" chip is white (`rgb(255,255,255)`) on the page background `#F0F4F5`. The spec says "muted ink on the page's own tint". In dark mode the chip fill is `rgb(11,50,64)`, the panel's color. It looks intentional (the chip uses the quiet-on-page tone); not compared with the Draft chip's fill.
2. Console: no errors or warnings, only the React DevTools info line. No requests outside localhost.

## Looked right

- **User menu, light and dark:** the Accounting group sits between Theme and Company settings, with a muted "Accounting" label like "Theme" and four text items with no icons. The menu is 240px wide and 466px tall. Arrow keys visit every item in order, and choosing a link closes the menu and opens the page.
- **The four pages, light and dark:** route and tab title correct. The h1 is 28px Instrument Sans with a "Coming soon" chip after it, over one rounded panel (16px radius, no border, no shadow) with an h2 and the spec's exact sentence, about 559px wide. No figures, charts or tables. Nothing scrolls.
- **Top bar:** no link marked as current on any of the four pages; all nine links fit at 1280px.
- **Dark mode tokens:** page `#04232E`, panel `rgb(11,50,64)`, text `rgb(205,216,219)`, chip text `rgb(154,177,184)`, menu `rgb(18,64,79)`.
- **Addresses:** `/accounting` redirects to `/accounting/profit-and-loss`; `/accounting/nope` shows "This page no longer exists".

Screenshots are in `.playwright-mcp/`.
