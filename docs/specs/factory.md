# Spec: The software factory

Part of the [spec](../spec.md), which has the summary, the terms, the quality rules and the index of every area file.

## The software factory

The factory builds a change from a GitHub issue on its own, on GitHub's computers. It takes the issue through the same stages a person takes a change through on their own computer, opens a pull request, and leaves the merge to a person. It records what each stage cost in tokens and how often the work had to go back, and `npm run factory:dashboard` shows that for every ticket.

Its files are `.github/workflows/factory.yml`, which runs it, `.github/factory/`, which holds its prompts, `factory.mjs` and `flow.mjs`, and `scripts/factory-dashboard.mjs` with `scripts/factory-dashboard-view.mjs`, which make the dashboard. `.github/workflows/merging-agent.yml` and `.github/workflows/review.yml` sit beside it, and this file doesn't change them.

### Starting a run

- **Z1.** A run starts when the repo's owner adds the `factory` label to an issue, or picks Factory, Run workflow in the Actions tab with an issue's number and the stage to start from. Nobody else's label or issue text starts one. The issue's title names the branch, lower case with hyphens, such as `paid-invoices`, and its text is the intent.
- **Z2.** The factory's scripts and prompts always come from the default branch, never from the branch being built, so a change can't rewrite the factory's rules for itself. A change to the factory counts from the first run after it's merged.
- **Z3.** The issue gets one comment from the factory, kept up to date: the branch, a checklist of Plan, Design, Build, Test, Pull request, Review and Review fixes, a link to the run, and how many cycles Test has taken (Z8). A run that stops marks the step it stopped at.

### The stages

- **Z4.** The stages run in this order, each ending in a commit named after it: Plan (`Plan: intent.md agreed`), Design (`Design: the spec`), Build: plan.md (`Build: plan.md`), Build (`Build: <the issue's title>`), Test, Pull request, Review (`Deploy: review`) and Review fixes (`Deploy: review fixes`). Plan, Design and Build: plan.md share one Claude Code session. Build starts a new one, which Test's agent and every return to Build carry on. Review starts a new session of its own.
- **Z5.** Test runs `npm run check:quick` itself first, and keeps its output with the run's transcripts. If the checks fail, Test has failed, with no agent: the factory writes `test-report.md` in the change's folder, starting `Verdict: failed`, followed by the end of the checks' output.
- **Z6.** If the checks pass, Test's agent uses the ui-check subagent on the pages the change adds or changes, signed in, and fixes nothing. It writes ui-check's report to `ui-check.md`, and `test-report.md`, whose first line is `Verdict: passed` or `Verdict: failed`, then each problem the change caused. A problem the change didn't cause doesn't fail it. A `test-report.md` without one of those two first lines counts as failed.
- **Z7.** Test's commit is `Test: checks and ui-check` when it passes, and `Test: failed, back to Build (cycle 1 of 3)` when it fails with cycles left.
- **Z8.** A failed Test goes back to Build. Build's session gets Test's report and the checks' output, fixes what the change caused, runs `npm run check:quick`, and commits `Build: fixes from Test (cycle 1 of 3)`. Then Test runs again. A ticket has at most three of these cycles, counted across all its runs, so a run started again doesn't get three more, and Review fixes' Test shares them.
- **Z9.** When Test fails with no cycle left, the factory opens the pull request as a draft and stops there. It skips the review, leaves the pull request as a draft with no passing status, and says on the issue and the pull request: "Test still fails after 3 cycles back to Build. A person needs to look at test-report.md."
- **Z10.** Pull request pushes the branch and opens a draft pull request with the intent as its text.
- **Z11.** Review uses the reviewer subagent on the branch against the default branch and changes nothing else. Its `review.md` starts with `Important findings: <n>`, then the report as the reviewer gave it, which the factory also posts on the pull request.
- **Z12.** With no Important findings, the factory skips Review fixes. Otherwise Review fixes goes back to Build's session, which fixes the Important findings and runs `npm run check:quick`. Then Test runs again, as in Z5 to Z9, with the cycles left. A `review.md` without the count runs Review fixes, to be safe.
- **Z13.** When the last Test has passed, and only then, the pull request is marked ready, with a passing `factory / npm run check:quick` status, and the issue's checklist says it's ready for a person to review and merge.
- **Z14.** A run started again from a stage carries on the issue's checklist, and keeps the steps already recorded on the branch (Z16). A ticket whose last Test failed has given up, so a run started again from Pull request or Finish never marks it ready. A run that stops commits what it recorded and pushes the branch, pull request or not, so the steps aren't lost.

### What the factory records

- **Z15.** Each step the factory takes is recorded: one run of one stage. A Build after a failed Test is a step of its own, and so is each Test.
- **Z16.** The steps are in `docs/changes/<branch>/factory-metrics.json`, committed with each step's commit, so the history of a change sits in git beside its intent and plan. The file holds the issue's number and title, the branch, the links to its runs, when it was last updated, the outcome, the most cycles a run may take, and the steps in order.
- **Z17.** Each step has its stage, when it started, how long it took, its turns, and its tokens in four kinds: input, output, cache read and cache write. It also has the models it used, its cost, and for Test its verdict. A step whose Claude Code stopped is marked `stopped`. How long it took is the factory's own clock, so Test's time includes the checks.
- **Z18.** A step's tokens and cost are Claude Code's own figures, never an estimate. They are the sum, across every model, of `model_usage_since_last_result` over the step's result events. That counts the step's subagents, such as ui-check, and only the step's own share of a session resumed from an earlier stage. A step with no agent, Pull request or a Test whose checks failed, has no tokens. A result event without `model_usage_since_last_result` puts a warning in the run's log, so a change in Claude Code's output can't pass as a step with no tokens. Only a ticket's own stages are recorded, never the merging agent's or the review agent's.
- **Z19.** A step's cost is what Claude Code reports at API list prices. The runs use the subscription of whoever made `CLAUDE_CODE_OAUTH_TOKEN`, so it's the API-equivalent cost, not money spent.
- **Z20.** The outcome is Working while a run goes, Ready for review after Z13, Tests failing after Z9, and Stopped when a run fails partway.
- **Z21.** Hops and cycles come from the steps. A ticket's hops are its steps less one. Each stage has a place in the order: Plan 1, Design 2, Build: plan.md 3, Build 4, Test 5, Pull request 6, Review 7, and Review fixes 4, because it's Build's work again. A hop to a stage with a lower place is a cycle, so Test → Build after a failed Test is one, and Review → Review fixes is one.
- **Z22.** The Books run, which came before the factory recorded anything, has its steps made once from the transcripts its run kept, by the same rule as Z18.

### The dashboard

- **Z23.** `npm run factory:dashboard` finds every `docs/changes/*/factory-metrics.json` in the working tree and on every branch git knows, its own and those fetched from GitHub, and keeps one for each issue, the one updated last. It reads git, not GitHub, so a ticket still on GitHub shows after `git fetch`. It writes `factory-dashboard/index.html`, which git ignores, prints its path and how many tickets it shows, and opens it in the default browser. `--no-open` leaves the browser alone.
- **Z24.** The page is one self-contained file. It loads nothing from the network and uses no packages beyond Node's, and the data is in the page.
- **Z25.** The page is titled "Factory runs". It leads with four figures for every ticket on it: Tickets, Tokens, API-equivalent cost and Cycles.
- **Z26.** A chart, Tokens by ticket, has a horizontal bar for each ticket in the table's order, named on its left and labeled with its tokens at its end. Hovering on or focusing a bar shows the ticket, its tokens and its API-equivalent cost.
- **Z27.** A table has a row for each ticket, newest issue first. Its columns are Ticket, Outcome, Plan, Design, Build: plan.md, Build, Test, Review, Review fixes, Tokens, Cost, Time, Hops and Cycles. A stage's column adds up every step of that stage, so Build includes its returns, and Pull request, which uses no tokens, has no column. Choosing a column's heading sorts by it, and choosing it again reverses the order.
- **Z28.** Choosing a row, by click, Enter or Space, opens that ticket below the table, and its bar in Tokens by ticket is marked as the open one. A chart, Tokens by stage, has a bar for each stage in the order of Z4, Pull request left out, named on its left and labeled with its tokens and share at its end, with the exact tokens and cost on hover or focus. Its path shows each step in order with an arrow between them, a Test marked passed or failed, and each cycle marked "Back to Build" or "Back for review fixes". Below the path is a table of its steps: Step, Stage, Verdict, Input, Output, Cache read, Cache write, Tokens, Cost, Turns and Time. The ticket's link opens its last run on GitHub, and only an `https://` address becomes a link.
- **Z29.** Tokens are shortened in the figures, the chart and the table, such as 950, 340K and 1.2M, with the exact count on hover. Costs are in US dollars with cents, such as $8.24. Times are like 4m 05s and 1h 32m.
- **Z30.** With no tickets, the page says "No factory runs yet. Label an issue factory on GitHub, then run git fetch and npm run factory:dashboard again." and has no chart or table.

### Dashboard screen

The page follows the app's [color tokens](visual-design.md#color-tokens) in light and dark mode, chosen by the system's setting. It uses the app's type, Instrument Sans with JetBrains Mono for figures, where they're installed, and falls back to the system's own faces, because the page loads no fonts. Figures and tables sit on panels on the page background, with 16px radius and no outline.

Both charts are one series each, so their bars are in ink, as the app's deals-won bars are, with 4px rounded ends, square at the baseline, no more than 24px thick, and faint grid lines. The open ticket's bar is Sea Green. The brand's five colors can't tell seven stages apart, since the chart validator puts Marigold and Coral under its line for telling colors apart, so no chart splits a bar into stages: each stage gets a bar of its own with its name beside it, and the table has every figure. A failed Test and a cycle say so in words, not color alone.

Every control works by keyboard, with the app's focus ring: the column headings are buttons, the rows take focus, and each part of the chart takes focus for its tooltip.
