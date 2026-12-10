# Accountable

SIDENOTE: this repo is part of a course by Ed Donner. If the student needs help, read `course/for_agents/`

## Where to find things

- `docs/spec.md`: read this first. A short summary of what the product is and does today, with an index of the area files. Together with them it's the authority on how the product behaves.
- `docs/specs/<area>.md`: the detail, one file per product area (such as `deals.md`, `dashboard.md`, `data-and-api.md`). After `docs/spec.md`, read only the area files the current change touches, found from its index.
- `docs/changes/<branch name>/`: one folder per change, named after its git branch, with its `intent.md` (what the change is for) and `plan.md` (how it gets built). Read only the current change's folder, the one for `git branch --show-current`; the other folders are past changes and aren't read.
- `docs/TECH_STACK.md`: the stack
- `docs/STANDARDS.md`: the coding standards every change follows
- `.claude/skills/brand`: the look, for UI work
- `docs/STATUS.md`: what's done so far
- `docs/IMPROVE.md`: follow it at Deploy, after the review fixes and before the merge
- `.claude/agents/`: two subagents. `reviewer` reviews a branch with `docs/REVIEW.md`, read-only. `ui-check` screenshots every page of the running app into `.playwright-mcp/` and checks it against the brand and the spec.

Keep the spec up to date in the same change: every area file the change affects, and `docs/spec.md` too when the summary, the index or the decisions table changes, so together they describe the product with the change in. A new area gets its own file and a row in the index. Requirement, rule and decision numbers are unique across the whole spec, so a new one takes the next free number. Write the spec from the code as built, not from the plan. If the code and the spec disagree, settle it before saying the work is done: fix the code, or fix the spec if the code is right, and ask if unsure. A problem you find and don't fix goes in your reply to the person, not only in `docs/STATUS.md`.

- Use `uv` as Python package manager. Always `uv run xxx` never `python3 xxx`, always use `uv add xxx` never `pip install xxx`
- Never use emojis in code or in print statements or logging
- Keep README.md concise

## Checks

- `npm run check` runs every check and fails if any fails: Prettier, ESLint, ruff format, ruff check, a complexity limit of 15 per function, tsc, ty, gitleaks and `npm test` with at least 80% unit test coverage. Run it before you say a piece of work is done, and fix what it finds without weakening a rule; if a rule doesn't suit the project, ask first. `npm run check:quick` skips the end-to-end tests.
- `npm run format` fixes the formatting.
- Hooks: a lefthook pre-commit hook (`lefthook.yml`, installed by `npm install`) formats the staged files, then runs ESLint, ruff check, tsc, ty and gitleaks, without the tests. In Claude Code, a Stop hook runs `npm run check:quick` at the end of each turn and sends any failure back once, and a PreToolUse hook blocks edits to `.env` files (`.claude/settings.json`, scripts in `.claude/hooks/`).
- gitleaks isn't an npm package: install it once with `brew install gitleaks` (or from its GitHub releases).

## Testing

- `npm test` runs every test: pytest (`backend/tests`), then Vitest (`frontend/src/**/*.test.ts(x)`), then Playwright in Chrome (`e2e/*.spec.ts`). It stops at the first suite that fails and exits non-zero.
- Run one part with `npm run test:api`, `test:web` or `test:e2e`. pytest and Vitest fail below 80% coverage, so when running a single test file, call `uv run pytest <file>` or, in `frontend/`, `npx vitest run <file>` directly.
- The Playwright tests start their own backend (port 8100, `e2e/.data/e2e.db`, today fixed to 2026-06-15) and frontend (port 5174), so they never touch `data/` and can run while the app is open. Any console error or warning fails a test.
- Never leave `test.only` in a test: both runners are set to fail the run if they find one.
- After changing the API, run `npm run api:types`; a pytest fails if the generated types are out of date.

Update `docs/STATUS.md` when you finish a piece of work