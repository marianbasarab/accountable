Verdict: passed

ui-check found nothing broken or off-brand on the Paid invoices page or the ten-link top bar, at 1280, 1440 and 1792 wide, in light and dark mode. Its full report is in `ui-check.md`. The factory's `npm run check:quick` passed, and was not run again.

## Not caused by this change

Nothing was found. Not checked by ui-check, and left to the end-to-end tests: the empty state, a failed read and a search that matches some rows. The bar was measured with today's date, not the widest one (`e2e/quality.spec.ts` measures that: 38px to spare at 1280px).
