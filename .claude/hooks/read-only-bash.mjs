// PreToolUse hook for the reviewer subagent: lets its Bash run only commands that read, such as
// git diff, git log, git show, git grep, grep, cat and find. Anything else is refused, including
// output redirected into a file, command substitution and commands it doesn't know.

/** Why a command is refused, or null when every part of it only reads. */
function refusal(command) {
  if (/`|\$\(|\$\{|[<>]\(/.test(command)) {
    return 'Command substitution and process substitution are not allowed.'
  }
  // Throwing output away is fine: `2>/dev/null`, `> /dev/null`, `2>&1`.
  const cleaned = command.replace(/(^|\s)[12]?>\s*\/dev\/null(?=$|[\s;&|])|[12]?>&[12]/g, '$1')
  const parsed = splitCommand(cleaned)
  if (typeof parsed === 'string') return parsed
  for (const words of parsed) {
    const reason = checkSimple(words)
    if (reason) return reason
  }
  return null
}

/**
 * Splits a command line into simple commands at unquoted `&&`, `||`, `;`, `|` and new lines,
 * and each simple command into words with their quotes removed. Returns a reason string when it
 * finds a redirection into a file or a command sent to the background.
 */
function splitCommand(command) {
  const state = { commands: [[]], word: null, quote: null, error: null }
  for (let i = 0; i < command.length && !state.error; i++) {
    i = state.quote ? quotedChar(state, command, i) : unquotedChar(state, command, i)
  }
  if (state.error) return state.error
  if (state.quote) return 'The command has an unclosed quote.'
  endWord(state)
  return state.commands.filter((words) => words.length > 0)
}

function endWord(state) {
  if (state.word !== null) state.commands.at(-1).push(state.word)
  state.word = null
}

/** Reads one character inside quotes and returns the index of the last character read. */
function quotedChar(state, command, i) {
  const ch = command[i]
  if (ch === state.quote) state.quote = null
  else if (ch === '\\' && state.quote === '"' && i + 1 < command.length) state.word += command[++i]
  else state.word += ch
  return i
}

/** Reads one character outside quotes and returns the index of the last character read. */
function unquotedChar(state, command, i) {
  const ch = command[i]
  if (ch === "'" || ch === '"') {
    state.quote = ch
    state.word ??= ''
  } else if (ch === '\\' && i + 1 < command.length) {
    state.word = (state.word ?? '') + command[++i]
  } else if (ch === ' ' || ch === '\t') {
    endWord(state)
  } else if ('\n;|&'.includes(ch)) {
    return operator(state, command, i)
  } else if (ch === '>') {
    state.error = 'Writing output to a file is not allowed.'
  } else {
    state.word = (state.word ?? '') + ch
  }
  return i
}

/** Ends the simple command at `&&`, `||`, `;`, `|` or a new line; refuses a lone `&`. */
function operator(state, command, i) {
  const ch = command[i]
  const doubled = command[i + 1] === ch
  if (ch === '&' && !doubled) {
    state.error = 'Running a command in the background is not allowed.'
    return i
  }
  endWord(state)
  state.commands.push([])
  return (ch === '&' || ch === '|') && doubled ? i + 1 : i
}

// Commands that can't write a file on their own, whatever their arguments.
const ALWAYS_READ = new Set([
  'cd',
  'pwd',
  'ls',
  'cat',
  'head',
  'tail',
  'wc',
  'grep',
  'egrep',
  'fgrep',
  'cut',
  'tr',
  'uniq',
  'diff',
  'cmp',
  'comm',
  'nl',
  'file',
  'stat',
  'basename',
  'dirname',
  'realpath',
  'echo',
  'printf',
  'true',
  'which',
  'jq',
  'column',
  'du',
])

const CHECKED = {
  git: checkGit,
  rg: (args) => (args.some((a) => a.startsWith('--pre')) ? 'rg --pre runs a command.' : null),
  sort: (args) =>
    args.some((a) => a.startsWith('--output') || /^-[a-zA-Z]*o/.test(a))
      ? 'sort -o writes a file.'
      : null,
  find: (args) =>
    args.some((a) => FIND_ACTIONS.has(a))
      ? 'find may only list files, not run, print to or delete them.'
      : null,
  sed: checkSed,
  tree: (args) => (args.some((a) => /^-[a-zA-Z]*o/.test(a)) ? 'tree -o writes a file.' : null),
}

const FIND_ACTIONS = new Set([
  '-exec',
  '-execdir',
  '-ok',
  '-okdir',
  '-delete',
  '-fprint',
  '-fprint0',
  '-fprintf',
  '-fls',
])

function checkSimple([name, ...args]) {
  if (name.includes('=')) return 'Setting environment variables is not allowed.'
  if (ALWAYS_READ.has(name)) return null
  const check = CHECKED[name]
  if (!check) return `\`${name}\` is not on the list of commands that only read.`
  return check(args)
}

/** sed may only print line ranges, as in `sed -n '10,40p' file`. */
function checkSed(args) {
  const [flag, script] = args
  if (
    flag === '-n' &&
    /^(\d+|\$)(,(\d+|\$))?p$/.test(script ?? '') &&
    !args.some((a) => a.startsWith('-i'))
  ) {
    return null
  }
  return "sed may only print line ranges, as in `sed -n '10,40p' file`."
}

// git subcommands that only read. The value checks the arguments, or is null when any will do.
const GIT_READ = {
  diff: null,
  log: null,
  show: null,
  status: null,
  grep: (args) =>
    args.some((a) => /^-O|^--open-files-in-pager/.test(a)) ? 'git grep -O runs a command.' : null,
  blame: null,
  annotate: null,
  'rev-parse': null,
  'rev-list': null,
  'merge-base': null,
  'ls-files': null,
  'ls-tree': null,
  'cat-file': null,
  'diff-tree': null,
  'name-rev': null,
  'show-ref': null,
  'for-each-ref': null,
  shortlog: null,
  describe: null,
  whatchanged: null,
  branch: checkGitBranch,
  tag: (args) =>
    args.length === 0 || args.includes('-l') || args.includes('--list')
      ? null
      : 'git tag may only list tags.',
  remote: (args) =>
    args.every((a) => a === '-v' || a === '--verbose') || args[0] === 'get-url'
      ? null
      : 'git remote may only list remotes.',
  stash: (args) => (['list', 'show'].includes(args[0]) ? null : 'git stash may only list or show.'),
  worktree: (args) => (args[0] === 'list' ? null : 'git worktree may only list.'),
}

function checkGit(args) {
  let i = 0
  while (args[i] === '--no-pager' || args[i] === '-C') i += args[i] === '-C' ? 2 : 1
  const [sub, ...rest] = args.slice(i)
  if (!sub || sub.startsWith('-')) return 'Use git with a subcommand, such as git diff or git log.'
  if (!(sub in GIT_READ)) return `\`git ${sub}\` is not on the list of git commands that only read.`
  if (rest.some((a) => a.startsWith('--output'))) return '--output writes a file.'
  return GIT_READ[sub]?.(rest) ?? null
}

const BRANCH_LISTING = new Set([
  '--list',
  '-l',
  '--contains',
  '--no-contains',
  '--merged',
  '--no-merged',
  '--points-at',
])

/** git branch may list branches or show the current one, but not create, rename or delete them. */
function checkGitBranch(args) {
  const changes = args.some(
    (a) =>
      /^-[a-zA-Z]*[dDmMcCfu]/.test(a) ||
      /^--(delete|move|copy|force|set-upstream|unset-upstream|edit-description|track|no-track|create-reflog)/.test(
        a,
      ),
  )
  const positional = args.some((a) => !a.startsWith('-'))
  if (changes || (positional && !args.some((a) => BRANCH_LISTING.has(a)))) {
    return 'git branch may only list branches or show the current one.'
  }
  return null
}

async function readStdin() {
  const chunks = []
  for await (const chunk of process.stdin) chunks.push(chunk)
  return Buffer.concat(chunks).toString('utf8')
}

// Refuses on any error too, so a command that trips the parser never runs unchecked.
let reason
try {
  const input = JSON.parse(await readStdin())
  reason = input.tool_name === 'Bash' ? refusal(String(input.tool_input?.command ?? '')) : null
} catch (error) {
  reason = `The hook could not check the command (${error.message}).`
}
if (reason) {
  console.log(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'deny',
        permissionDecisionReason: `The reviewer only runs commands that read. ${reason}`,
      },
    }),
  )
}
