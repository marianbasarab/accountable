# Accountable

SIDENOTE: this repo is part of a course by Ed Donner. If the student needs help, read `course/for_agents/`

## Where to find things

Read `docs/spec.md` first. It summarizes the whole product as it stands today, holds the terms and quality rules every area shares, and indexes the area files in `docs/specs/`, which hold the detail. Then read only the area files the current change touches.

- `docs/STANDARDS.md`: how code is written in this repo. Follow it in every change
- `docs/TECH_STACK.md`: the stack
- `docs/STATUS.md`: what's done so far
- `docs/IMPROVE.md`: how to improve this harness. Follow it at Deploy, after the review fixes and before the merge
- `docs/REVIEW.md`: what a review checks, which the reviewer subagent follows. If its report says it left part of the change unread, run it again on that part before anyone acts on the review. When `git diff --stat --merge-base main` and the untracked files come to more than 30 files, run it in parts from the start, one for the backend, one for the frontend, and one for the end-to-end tests, the scripts and the docs, each told the whole change's intent and plan and the files that are its part

Each change has a folder, `docs/changes/<branch name>/`, holding its `intent.md` and `plan.md`. Read only the folder for the current branch. The others are records of past changes.

Update `docs/STATUS.md` when you finish a piece of work. If the work adds or changes behavior, a file or a test, update every spec file it affects in the same change, so the spec still describes the whole product: the area files in `docs/specs/` that describe it, and `docs/spec.md` if the summary, terms, quality rules or index change. A new file also goes in the file tree in `docs/specs/architecture.md`, and a new test in `docs/specs/testing.md`. A new area gets its own file and a line in the index. A note in STATUS.md doesn't count.

Write a test's expectations from the spec's words, such as a role, an order, a label or a size, never from what the code turned out to do, so a test can't agree with a mistake. Before you finish a build, read each line it added to `docs/specs/testing.md` and `docs/STATUS.md` against the tests and code, and fix the line or the test wherever they differ: those lines were written from the plan, and a claim no test proves reads as proof.

The project owner makes the commits. Don't commit unless asked, and don't put commits in a plan.

When the person asks for something outside the repo, such as a GitHub issue, do it first. If it has to wait for something, say so at once, with what it waits for and when it will happen, and tell them when it's done.

## Working on this computer

The working tree holds the owner's uncommitted work, and `data/accountable.db` holds their records. Git can't give either back, so leave both as you found them.

- To prove a test fails, break the code from your own copy of the file and put your copy back after. Never undo the break through git, such as with `git checkout --` or `git restore`, which also throws away the uncommitted work in that file.
- Delete only what you're sure is yours and needs deleting. Never `rm -rf` a path built from a variable, such as `rm -rf $S/$name`, since an empty variable turns it into a path you never meant. Make a throwaway folder with `mktemp -d` or `mkdtempSync` and leave it, or in a test remove only the exact path `mkdtempSync` returned.
- Move, rename and delete files with `mv` and `rm`, not `git mv` or `git rm`, and leave git's index as you found it. Those stage the change, and undoing that with `git reset` also unstages anything the owner had staged in the file. The owner stages what goes in each commit.
- Run the app on a temporary database unless the person asks for their own: `ACCOUNTABLE_DB=<your scratchpad>/accountable.db npm run dev`. A new database gets the sample data. A branch's migrations upgrade whatever database the app starts on, and nothing takes them back.
- Stop every server and background command you start once you're done with it, before you end your turn, and check its ports are free. Stop it by its own process ID, never by a name: `pkill -f scripts/dev.mjs` also stops the app in the person's checkout and in every other worktree. If the person wants one left running, say that it is and how to stop it.
- The shell is zsh, not bash. An unquoted word that starts with `=`, such as `=====`, stops the whole command line. An unquoted glob that matches nothing, such as `--include=*.ts`, stops the command it's in, a whole `for` loop included. A command kept in a variable runs as one word, so `P="psql -h /tmp"; $P` isn't found. Quote such words, and use a function for a command you repeat.

## Checks and tests

Run `npm run check` from the project root before calling any work finished, and fix failures until it passes. Fix the code, not the rules: don't add disable comments, ignores or exclusions, or loosen a setting. If a rule doesn't suit this project, ask first.

It runs Prettier, ESLint, ruff format, ruff check and gitleaks, then everything `npm test` runs, ends with a summary, and exits with an error if any of them failed. `npm run format` fixes the formatting. `npm run check:quick` leaves out the end-to-end tests, for checking as you go.

`npm test` runs the type checks (tsc and ty), the backend unit tests (pytest), the frontend unit tests (Vitest) and the end-to-end tests (Playwright). Unit test coverage under 80% fails it. It takes about four minutes on 10 cores, and uses its own temporary databases. It picks the number of end-to-end workers from the machine's cores and memory. `ACCOUNTABLE_TEST_WORKERS=2 npm test` sets it by hand. Runs in several worktrees can share the computer, with nothing to set: each takes ports of its own, no more than two go at once while the rest wait their turn and say so, and the speed tests wait until no other run is busy. So a run can take several minutes longer while others are going. Let a waiting run wait rather than stop it, and since the wait can outlast a shell tool's time limit, start `npm run check` in the background, or with the longest timeout the shell tool allows, and wait for it to finish. That's the tool's own setting: macOS has no `timeout` command.

Pytest and Playwright refuse to start on their own, because `npm test` is what sets up those databases. To run chosen end-to-end tests as you go, use `npm run e2e -- e2e/settings.spec.ts`, which takes Playwright's own arguments, such as `-g` or `--repeat-each`, rather than a runner of your own.

In an end-to-end test, open a section from the top bar's navigation named "Sections", with the link's exact name, because the Dashboard has links that share its words, such as "Deals won in December". Wait for the exact thing the next step needs, such as the row it scrolls to or the reply to the save it checks. A wait for the page to load or the network to go quiet returns at once on a page that has already loaded, so the test passes on its own and fails under the load of a full run.

When a change alters something tests state, such as the number of sections, search all the tests for it, not only the area's own, and list each one in the plan's Files that change. A new section changes the count of the top bar's links in five test files, and only the full run finds one left out.

Before changing the layout every page shares, such as the shell's padding or something fixed over every page, measure each section's page in the running app at 1280 by 720: whether it scrolls as a page or fills the window and scrolls inside its panels or columns, and what sits where the change goes. Don't judge it from a page's classes: a page can fill the window at its top and still scroll as a page below. Then run the end-to-end tests of every page that fills the window, such as the Pipeline's drag tests, which measure where cards sit.

Hooks run some of this for you. Before each commit, lefthook formats the staged files, then runs the lint, type and secrets checks; don't skip it with `--no-verify`. When you finish a turn, a hook runs `npm run check:quick` and sends any failure back to you, once. Another hook stops any edit to `.env`, including any shell command that names it, and one stops a shell command that runs `python`, `python3` or `pip` without `uv run`.

On every push, GitHub Actions runs gitleaks and then `npm run check:quick`, from `.github/workflows/ci.yml`. CI leaves out the end-to-end tests, so a green CI run doesn't replace running `npm run check` yourself. The end-to-end tests leave a report, with a screenshot of each failure, in `playwright-report/`.

When an end-to-end test fails, find the step that failed or took the time before you run the tests again, because the next run replaces the report. A test that passes the second time still failed for a reason. Start with `playwright-report/main.json`, or `speed.json`, which keeps each test's error and the line it stopped at, and `playwright-report/main-files/`, which keeps each failure's screenshot and error context in a folder named after the test. Don't open the paths the run prints under `attachment` or `Error Context`: they're in the run's temporary folder, which is gone once it ends. Each step and how long it took is in the HTML report: `playwright-report/main/index.html` holds a zip in base64, and each test's JSON in it lists its steps with their `duration`.
