# Intent: what the factory spends, and how often it goes back

## Problem

The software factory takes each issue labeled `factory` through its stages on GitHub's computers, but nobody can see what each stage costs in AI tokens. Claude Code reports its tokens at the end of every stage, in the transcripts the run keeps as an artifact, and nothing reads them.

The factory also never goes back. Test runs the checks and ui-check and fixes what it finds in the same stage, so a change that failed its tests three times looks just like one that passed the first time. The owner can't tell which changes needed rework, or what the rework cost.

## Proposed outcome

1. **The factory goes back when Test fails.** Test runs the checks and ui-check and fixes nothing. When something fails, the factory hops back to Build, whose agent fixes what Test found, and then runs Test again. A review with Important findings goes back to Build the same way, through Review fixes, and Test runs again after the fixes. That's at most three trips from Test back to Build in a run.
2. **The factory records every step.** For each stage it runs, it records the tokens (input, output, cache read and cache write, with subagents included), the cost at API list prices that Claude Code reports, the turns, how long it took, and Test's verdict. It writes them to `docs/changes/<branch>/factory-metrics.json` and commits the file with each stage's commit, so the history stays in git beside the change's intent and plan.
3. **An interactive dashboard.** `npm run factory:dashboard` builds a page from every `factory-metrics.json` it can find and opens it in the browser. That includes those in the working tree and those on branches fetched from GitHub. The page has one row for each ticket, with tokens for each stage, total tokens, cost, time, hops and, in a column of its own, cycles. Every column sorts. Opening a row shows the path the ticket took, such as Plan → Design → Build → Test ✗ → Build → Test ✓ → Pull request → Review → Review fixes → Test ✓, and the steps with their figures.

The words:

- **Step:** one run of one stage. Build that runs again after a failed Test is a second Build step.
- **Hop:** moving from one step to the next. A ticket's hops are its steps less one.
- **Cycle:** a hop back to an earlier stage. Test → Build after Test failed is one, and so is Review → Review fixes after the review found Important findings.

## Decisions

- **Test's verdict doesn't rest on the agent's word.** The factory runs `npm run check:quick` itself, and a failure fails Test whatever an agent says. When the checks pass, an agent runs ui-check and writes `test-report.md`, which starts with `Verdict: passed` or `Verdict: failed`. A missing or unreadable verdict counts as failed.
- **Failing checks skip ui-check.** There's nothing worth looking at until the checks pass, so when they fail, Test goes straight back to Build with their output and uses no tokens.
- **Three cycles from Test, then a person decides.** If Test still fails after the third trip back to Build, the factory still opens the pull request, so a person can see the work, but leaves it as a draft. It skips the review and says on the issue and on the pull request that Test is still failing.
- **Review fixes run only when there's something to fix.** The reviewer's report starts with `Important findings: <n>`. With none, the factory skips Review fixes, and there's no cycle. A missing count runs them, to be safe.
- **Tokens come from Claude Code, never an estimate.** A stage's tokens are the sum of `model_usage_since_last_result` over its result events. That's what the stage itself used, its subagents included, even in a session resumed from an earlier stage, whose own totals add up the whole session.
- **Cost is what Claude Code reports at list prices.** The runs use the subscription behind `CLAUDE_CODE_OAUTH_TOKEN`, so the dashboard calls it the API-equivalent cost, not money spent.
- **The dashboard is a file, not part of the app.** It's one self-contained HTML page in `factory-dashboard/`, which git ignores. It loads nothing from the network and needs no packages beyond Node's. It reads git, not GitHub, so to see a ticket still on GitHub, run `git fetch fork` first. Nothing goes into Accountable or its database.
- **The Books run is recorded from its saved logs.** Its transcripts, in the run's artifact, give the same figures the factory now records, so `docs/changes/books/factory-metrics.json` is made from them once. The dashboard then has a real ticket in it from the start.

## Constraints

- The factory's scripts and prompts still come from the default branch, never from the branch being built, so this change has to be on GitHub's `main` before it counts any ticket.
- A run that stops partway, or starts again from a stage, keeps the steps it already recorded, because the file is on the branch.
- A run that stops still pushes its branch with the steps so far, so its tokens aren't lost.
- The dashboard follows the brand skill's colors and type, in light and dark mode, and works by keyboard with a visible focus ring.
- The merging agent and the review agent for people's pull requests are left as they are, and so is how a person reviews and merges.

## Not in this change

- Tokens for the merging agent and `review.yml`
- Reading the runs from GitHub's API, or downloading artifacts, from the dashboard
- The `docs/IMPROVE.md` step in the factory
- A deploy

## Success criteria

1. A factory run leaves `docs/changes/<branch>/factory-metrics.json` on its branch, with one step for each stage it ran, and each step's tokens equal what Claude Code reported for it.
2. A failed Test sends the work back to Build, and Test runs again, at most three times. The file shows each hop, and the checklist on the issue shows the cycles.
3. `npm run factory:dashboard` opens a page that lists each ticket with its tokens for each stage, total tokens, cost, time, hops and cycles, sorts by any column, and shows a ticket's path and steps when its row is opened.
4. The Books ticket is on the dashboard with its eight steps, seven hops and one cycle, Review → Review fixes, because its review found one Important finding. The paid invoices ticket appears once its run is done and its branch is fetched.
