// Runs every check in turn, even after one fails, then lists what passed and what failed.
// `node scripts/check.mjs --quick` leaves out the end-to-end tests.
import { spawnSync } from 'node:child_process'

const checks = [
  ['Prettier', 'prettier --check .'],
  ['ESLint', 'eslint . --max-warnings 0'],
  ['ruff format', 'uv run ruff format --check'],
  ['ruff check', 'uv run ruff check'],
  ['tsc', 'npm run typecheck --workspace frontend'],
  ['ty', 'uv run ty check'],
  [
    'gitleaks (working tree)',
    'gitleaks dir . --config .gitleaks.toml --redact --verbose --no-banner',
  ],
  [
    'gitleaks (git history)',
    'gitleaks git . --log-opts="--full-history HEAD" --config .gitleaks.toml --redact --verbose --no-banner',
  ],
  ['pytest with coverage', 'npm run test:api'],
  ['Vitest with coverage', 'npm run test:web'],
  ['Playwright', 'npm run test:e2e', { e2e: true }],
]

const quick = process.argv.includes('--quick')
const results = []

for (const [name, command, options = {}] of checks) {
  if (quick && options.e2e) continue
  console.log(`\n=== ${name}: ${command}\n`)
  const { status } = spawnSync(command, { stdio: 'inherit', shell: true })
  results.push({ name, passed: status === 0 })
}

console.log('\n=== Summary\n')
for (const { name, passed } of results) console.log(`${passed ? 'PASS' : 'FAIL'}  ${name}`)

const failed = results.filter((result) => !result.passed).length
console.log(
  failed
    ? `\n${failed} of ${results.length} checks failed.`
    : `\nAll ${results.length} checks passed.`,
)
process.exit(failed ? 1 : 0)
