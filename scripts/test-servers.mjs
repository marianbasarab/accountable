// Starts one backend and one Vite server for each Playwright worker, all at once, and the stand-in
// for OpenRouter that worker's backend calls. Playwright's own webServer list starts them one after
// another, at about 1.4s each.

import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

import { ROOT, STAND_IN_ADDRESS, isReady, localEnv, runSync, start } from "./setup.mjs";
import { startStandIn } from "./test-openrouter.mjs";
import { READY, stackFor } from "./test-plan.mjs";

/** Where a worker's tests find its stand-in for OpenRouter: a file beside the worker's database. */
export const STAND_IN_FILE = "openrouter-url";
/** A key for the stand-in, which takes any. Never a real one, which no test may have. */
const MADE_UP_KEY = "sk-or-v1-made-up-for-the-end-to-end-tests";

const WAIT_MS = 60_000;

const vite = path.join(ROOT, "node_modules", "vite", "bin", "vite.js");
const workers = Number(process.env.ACCOUNTABLE_TEST_WORKERS);
const slot = Number(process.env.ACCOUNTABLE_TEST_SLOT);
const servers = [];

function stopEverything(message) {
  console.error(message);
  for (const { child } of servers) child.kill();
  process.exit(1);
}

// Servers sharing an empty cache would all try to fill it, so it's filled first.
if (runSync(process.execPath, [vite, "optimize", "frontend", "--logLevel", "warn"]).status !== 0) {
  stopEverything("Couldn't prepare the frontend for the tests.");
}

for (let index = 0; index < workers; index += 1) {
  const stack = stackFor({ slot, worker: index, database: process.env.ACCOUNTABLE_DB });
  mkdirSync(path.dirname(stack.database), { recursive: true });
  // On a port the system picks, so the run's ports stay as test-plan.mjs shares them out.
  const standIn = await startStandIn();
  writeFileSync(path.join(path.dirname(stack.database), STAND_IN_FILE), standIn.address);
  const env = {
    ...localEnv(),
    ACCOUNTABLE_DB: stack.database,
    ACCOUNTABLE_WEB_PORT: String(stack.webPort),
    ACCOUNTABLE_API_PORT: String(stack.apiPort),
    OPENROUTER_API_KEY: MADE_UP_KEY,
    [STAND_IN_ADDRESS]: `${standIn.address}/v1`,
  };
  const apiPort = String(stack.apiPort);
  const backend = [
    "run",
    "--no-sync",
    "uvicorn",
    "accountable.main:app",
    "--host",
    "127.0.0.1",
    "--port",
    apiPort,
    "--log-level",
    "warning",
  ];
  servers.push(
    { url: `http://127.0.0.1:${apiPort}/api/meta`, child: start("uv", backend, { env }) },
    {
      url: `http://127.0.0.1:${stack.webPort}/`,
      child: start(process.execPath, [vite, "frontend", "--logLevel", "warn"], { env }),
    },
  );
}

for (const { child, url } of servers) {
  child.on("exit", () => stopEverything(`The test server for ${url} stopped. Is something else using that port?`));
}

async function isUp(url) {
  try {
    return isReady(await fetch(url));
  } catch {
    return false;
  }
}

async function waitFor(url) {
  const deadline = Date.now() + WAIT_MS;
  while (!(await isUp(url))) {
    if (Date.now() > deadline) stopEverything(`The test server for ${url} didn't start in time.`);
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
}

await Promise.all(servers.map(({ url }) => waitFor(url)));
console.log(READY);
