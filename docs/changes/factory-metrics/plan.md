# Plan: what the factory spends, and how often it goes back

## Files that change

New:

- `.github/factory/flow.mjs`: pure functions, with no git, GitHub or Claude Code, which `factory.mjs` and the dashboard both import:
  - `stepUsage(streamJson)`: tokens, cost, turns and models from a stage's Claude Code output (Z18)
  - `readVerdict(text)` (Z6) and `importantFindings(text)` (Z11)
  - `afterTest({ verdict, cyclesUsed, maxCycles })`: `"go on"`, `"back to build"` or `"give up"` (Z8, Z9)
  - `needsReviewFixes(reviewText)` (Z12)
  - `emptyMetrics()`, `addStep()`, `PLACES` and `STAGE_ORDER` (Z16, Z17, Z21)
  - `summarize(metrics)`: hops, cycles, tokens and cost by stage and in total, and time (Z21, Z27)
- `.github/factory/4-fix.md`: the prompt for going back to Build after a failed Test (Z8)
- `scripts/factory-dashboard.mjs`: finds the metrics files in the working tree and on every branch, keeps the newest for each issue, and writes and opens `factory-dashboard/index.html` (Z23, Z24)
- `scripts/factory-dashboard-view.mjs`: `renderDashboard(root, tickets)`, the page's own script, inlined into the page (Z25 to Z30)
- `scripts/factory-dashboard.css`: the page's look, inlined into it
- `scripts/factory-flow.test.mjs`, `scripts/factory-run.test.mjs` (added after the review) and `scripts/factory-dashboard.test.mjs`
- `docs/changes/books/factory-metrics.json`: made once from the Books run's saved transcripts (Z22)

Changed:

- `.github/factory/factory.mjs`: `claude()` returns the step's usage, each stage records its step in `factory-metrics.json` before its commit, the new `test` and `review-fix` commands run the Test loop, and the checklist and finish follow Z3, Z9 and Z13. Runs that stop commit and push (Z14).
- `.github/factory/5-test.md`: ui-check only, fix nothing, write `test-report.md` with its verdict (Z6)
- `.github/factory/6-review.md`: `review.md` starts with `Important findings: <n>` (Z11)
- `.github/factory/7-review-fix.md`: unchanged words, now run only when there are findings
- `.github/workflows/factory.yml`: the Test step runs the loop, Review is skipped when Test gave up, and Review fixes runs the loop again
- `package.json`: `factory:dashboard`
- `eslint.config.js`: browser globals for `scripts/factory-dashboard-view.mjs`, which runs in the page
- `.gitignore`: `factory-dashboard/`
- `docs/STATUS.md`: the merge and this change

The spec files changed in Design.

## Order of work

1. Write `flow.mjs` and `scripts/factory-flow.test.mjs`. Test the token sums against the shape of the Books run's real output.
2. Make `docs/changes/books/factory-metrics.json` from the Books transcripts with `flow.mjs`, and check each step's tokens against the totals Claude Code printed.
3. Change `factory.mjs`, the prompts and `factory.yml`. Check `factory.mjs` by running its decisions with a fake `claude` and fake checks in a throwaway repo, since it can't run on GitHub from here.
4. Write the dashboard script and view, and their test. Check the stage palette with the dataviz validator in both modes.
5. Open the dashboard on the real data in a browser, in light and dark mode, by keyboard, and look at it.
6. `npm run check`, then STATUS.

## Risks

- **`factory.mjs` can only really be tested on GitHub.** The decisions move into `flow.mjs`, which is tested. A dry run with stand-ins for `claude` and the checks covers the loop's wiring. The first real run is the paid invoices ticket.
- **A failing Test with no agent may give Build too little to go on.** The checks' whole output stays in the run's temporary folder, and `4-fix.md` points at it.
- **Committing on every step could leave the metrics file out of step.** It's written before each commit, and on failure it's committed and pushed.
- **The dashboard's script runs in the page and in jsdom.** It uses only DOM features jsdom has, and builds the chart in SVG without measuring text.
- **The merge moved the Copilot to X.** The full run has to pass on the merged tree, its end-to-end tests included.

## Proof

Unit tests (Vitest, which already runs `scripts/*.test.mjs`):

- `scripts/factory-flow.test.mjs`: everything the `factory-flow` line in `testing.md` lists
- `scripts/factory-dashboard.test.mjs`: everything the `factory-dashboard` line in `testing.md` lists

No end-to-end test: the dashboard isn't part of the app. It's looked at in Chrome by hand, and the factory is proven by the paid invoices run (testing.md, By hand).
