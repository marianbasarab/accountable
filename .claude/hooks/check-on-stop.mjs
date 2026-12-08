// Stop hook: runs `npm run check:quick` when Claude finishes a turn and sends any failure back
// to Claude to fix. It blocks only once: when Claude is already continuing because of this hook
// (stop_hook_active), it lets Claude stop, so it can never loop. A working tree that already
// passed is not checked again, so turns that change nothing stay quick.
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const MAX_LINES_PER_CHECK = 60

const input = JSON.parse(await readStdin())
if (input.stop_hook_active) process.exit(0)

const projectDir = process.env.CLAUDE_PROJECT_DIR ?? input.cwd ?? process.cwd()
process.chdir(projectDir)

const fingerprint = workingTreeFingerprint()
const passedFile = join(tmpdir(), `check-quick-passed-${hash(projectDir).slice(0, 12)}`)
if (fingerprint && existsSync(passedFile) && readFileSync(passedFile, 'utf8') === fingerprint) {
  process.exit(0)
}

// Plain text without colour codes, with stderr in its place among stdout.
const run = spawnSync('npm run check:quick 2>&1', {
  shell: true,
  encoding: 'utf8',
  maxBuffer: 64 << 20,
  env: { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0' },
})
const output = run.stdout ?? ''

if (run.status === 0) {
  if (fingerprint) writeFileSync(passedFile, fingerprint)
  process.exit(0)
}

console.log(
  JSON.stringify({
    decision: 'block',
    reason: `npm run check:quick failed. Fix these, without weakening any rule, then finish.\n\n${failures(output)}`,
  }),
)

/** The output of each failed check, cut to its last lines, then the summary. */
function failures(text) {
  const sections = text.split(/^=== /m)
  const summary = sections.find((section) => section.startsWith('Summary')) ?? ''
  const failed = new Set([...summary.matchAll(/^FAIL {2}(.+)$/gm)].map((match) => match[1].trim()))
  const details = sections
    .filter((section) => failed.has(section.split(':')[0].trim()))
    .map((section) => {
      const lines = section.trimEnd().split('\n')
      const [title, ...body] = lines
      const tail = body.length > MAX_LINES_PER_CHECK ? body.slice(-MAX_LINES_PER_CHECK) : body
      return `=== ${title}\n${tail.join('\n')}`
    })
  if (!details.length) return text.split('\n').slice(-80).join('\n')
  return `${details.join('\n\n')}\n\n=== ${summary.trim()}`
}

/** Changes on disk since the last commit, so an unchanged tree isn't checked twice. */
function workingTreeFingerprint() {
  const git = (args) => spawnSync('git', args, { encoding: 'buffer', maxBuffer: 256 << 20 })
  const head = git(['rev-parse', 'HEAD'])
  const diff = git(['diff', 'HEAD', '--binary'])
  const untracked = git(['ls-files', '--others', '--exclude-standard', '-z'])
  if (head.status !== 0 || diff.status !== 0 || untracked.status !== 0) return null
  const digest = createHash('sha256').update(head.stdout).update(diff.stdout)
  for (const file of untracked.stdout.toString().split('\0').filter(Boolean)) {
    digest.update(file)
    if (existsSync(file)) digest.update(readFileSync(file))
  }
  return digest.digest('hex')
}

function hash(text) {
  return createHash('sha256').update(text).digest('hex')
}

async function readStdin() {
  let data = ''
  for await (const chunk of process.stdin) data += chunk
  return data || '{}'
}
