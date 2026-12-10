// Runs a command with the settings from `.env`, the same way on every operating system.
//
//   node scripts/with-env.mjs [--no-env-file] [NAME=value ...] command [args ...]
//
// `.env` is read if it exists, without replacing a setting the shell already has. Leading
// NAME=value pairs are set over both, and `--no-env-file` leaves `.env` out entirely. PORT gets
// 8000 when nothing sets it. A `{NAME}` in an argument becomes that setting's value, since
// `$NAME` and `%NAME%` each work in only some shells. The tests never use this script, so
// they behave the same whatever `.env` holds.
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'

const ENV_FILE = '.env'
const DEFAULT_PORT = '8000'
const ASSIGNMENT = /^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/s

function parse(argv) {
  const args = [...argv]
  let readEnvFile = true
  const settings = {}
  if (args[0] === '--no-env-file') {
    readEnvFile = false
    args.shift()
  }
  while (args.length && ASSIGNMENT.test(args[0])) {
    const [, name, value] = args.shift().match(ASSIGNMENT)
    settings[name] = value
  }
  return { readEnvFile, settings, command: args }
}

function fillIn(arg) {
  return arg.replace(/\{([A-Za-z_][A-Za-z0-9_]*)\}/g, (_, name) => process.env[name] ?? '')
}

// The command runs through the shell, so `npm` and `uv` are found on Windows as elsewhere.
function quote(arg) {
  return /^[\w@%+=:,./-]+$/.test(arg) ? arg : `"${arg.replace(/(["\\$`])/g, '\\$1')}"`
}

const { readEnvFile, settings, command } = parse(process.argv.slice(2))
if (!command.length) {
  console.error(
    'Usage: node scripts/with-env.mjs [--no-env-file] [NAME=value ...] command [args ...]',
  )
  process.exit(2)
}

if (readEnvFile && existsSync(ENV_FILE)) process.loadEnvFile(ENV_FILE)
Object.assign(process.env, settings)
process.env.PORT ||= DEFAULT_PORT

const child = spawn(command.map(fillIn).map(quote).join(' '), { stdio: 'inherit', shell: true })

// Ctrl+C reaches the command from the terminal itself, so it isn't passed on a second time,
// which would make Uvicorn stop without finishing its requests. Render stops the app with SIGTERM.
process.on('SIGINT', () => {})
for (const signal of ['SIGTERM', 'SIGHUP']) process.on(signal, () => child.kill(signal))

child.on('error', (error) => {
  console.error(error.message)
  process.exit(1)
})
child.on('exit', (code, signal) => process.exit(code ?? (signal ? 1 : 0)))
