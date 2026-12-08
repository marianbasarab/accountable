// PreToolUse hook: refuses any edit to a .env file (.env, .env.local and so on; .env.example is
// allowed). It covers the file tools, and Bash commands that would write, move or delete one.
import { basename } from 'node:path'

const input = JSON.parse(await readStdin())
const tool = input.tool_name
const args = input.tool_input ?? {}

const ENV_NAME = /^\.env(\.[\w-]+)?$/
const isEnvFile = (path) => {
  const name = basename(String(path ?? ''))
  return ENV_NAME.test(name) && name !== '.env.example'
}

// A .env path inside a shell command, such as `.env`, `./.env.local` or `"config/.env"`.
const ENV_PATH = String.raw`(?:^|[\s'"=/<>(])\.env(?!\.example\b)(?:\.[\w-]+)?(?=$|[\s'";|&)<>])`
const ENV_IN_COMMAND = new RegExp(ENV_PATH)
// Output redirected straight into one, such as `> .env` or `>> ./.env.local`.
const REDIRECT_INTO_ENV = new RegExp(String.raw`\d?>{1,2}\s*['"]?[^\s'";|&]*?` + ENV_PATH)
// Commands that write, move or delete the files they are given, and in-place edits.
const WRITING_COMMAND =
  /^(?:\w+=\S*\s+)*(?:sudo\s+)?(?:tee|cp|mv|rm|truncate|touch|ln|dd|install|unlink|shred|(?:sed|perl|ruby)\b.*\s-[a-zA-Z]*i)\b/
// Inline scripts that write a file.
const INLINE_WRITE = /\b(?:writeFile\w*|appendFile\w*|write_text|open\([^)]*['"][wa+])/

/** Whether one simple command (no `;`, `&&`, `||`, `|` or new line) changes a .env file. */
const changesEnvFile = (part) =>
  ENV_IN_COMMAND.test(part) &&
  (REDIRECT_INTO_ENV.test(part) || WRITING_COMMAND.test(part.trim()) || INLINE_WRITE.test(part))

function blockedReason() {
  if (['Edit', 'Write', 'MultiEdit'].includes(tool) && isEnvFile(args.file_path)) {
    return `${basename(args.file_path)} holds secrets, so Claude may not edit it.`
  }
  if (tool === 'NotebookEdit' && isEnvFile(args.notebook_path)) {
    return 'A .env file holds secrets, so Claude may not edit it.'
  }
  if (tool === 'Bash') {
    const command = String(args.command ?? '')
    if (command.split(/&&|\|\||[;|\n]/).some(changesEnvFile)) {
      return 'This command would change a .env file, which holds secrets, so Claude may not run it.'
    }
  }
  return null
}

const reason = blockedReason()
if (reason) {
  console.log(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'deny',
        permissionDecisionReason: `${reason} Ask the user to make the change themselves.`,
      },
    }),
  )
}

async function readStdin() {
  let data = ''
  for await (const chunk of process.stdin) data += chunk
  return data || '{}'
}
