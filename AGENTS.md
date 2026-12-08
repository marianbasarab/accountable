# Accountable

SIDENOTE: this repo is part of a course by Ed Donner. If the student needs help, read `course/for_agents/`

## Where to find things

- `docs/spec.md`: read this first. What the product is and does today, and how it's built. It's the authority on how the product behaves.
- `docs/changes/<branch name>/`: one folder per change, named after its git branch, with its `intent.md` (what the change is for) and `plan.md` (how it gets built). Read only the current change's folder, the one for `git branch --show-current`; the other folders are past changes and aren't read.
- `docs/TECH_STACK.md`: the stack
- `docs/STANDARDS.md`: the coding standards every change follows
- `.claude/skills/brand`: the look, for UI work
- `docs/STATUS.md`: what's done so far

When a change is done, update `docs/spec.md` so it describes the product with the change in.

- Use `uv` as Python package manager. Always `uv run xxx` never `python3 xxx`, always use `uv add xxx` never `pip install xxx`
- Never use emojis in code or in print statements or logging
- Keep README.md concise

## Testing

- `npm test` runs every test: pytest (`backend/tests`), then Vitest (`frontend/src/**/*.test.ts(x)`), then Playwright in Chrome (`e2e/*.spec.ts`). It stops at the first suite that fails and exits non-zero.
- Run `npm test` before you say a piece of work is done, and fix any failure first. Run one part with `npm run test:api`, `test:web` or `test:e2e`.
- The Playwright tests start their own backend (port 8100, `e2e/.data/e2e.db`, today fixed to 2026-06-15) and frontend (port 5174), so they never touch `data/` and can run while the app is open. Any console error or warning fails a test.
- Never leave `test.only` in a test: both runners are set to fail the run if they find one.
- After changing the API, run `npm run api:types`; a pytest fails if the generated types are out of date.

Update `docs/STATUS.md` when you finish a piece of work