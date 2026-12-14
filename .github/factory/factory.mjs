// The factory's steps, run by .github/workflows/factory.yml, merging-agent.yml and review.yml.
//
//   node .github/factory/factory.mjs start            names the branch and starts the checklist
//   node .github/factory/factory.mjs stage <name>     runs one stage with Claude Code and commits it
//   node .github/factory/factory.mjs test             Test, going back to Build while it fails (Z5 to Z9)
//   node .github/factory/factory.mjs pull-request     pushes the branch and opens a draft pull request
//   node .github/factory/factory.mjs review-fix       Review fixes, if the review found any, then Test again
//   node .github/factory/factory.mjs merge            the merging agent: merges main into this branch
//   node .github/factory/factory.mjs failed           marks the checklist where the run stopped
//
// Claude Code signs in with CLAUDE_CODE_OAUTH_TOKEN, so the runs use the subscription of whoever
// made the token. GitHub calls use the workflow's own token (GH_TOKEN).
//
// Each step is recorded in docs/changes/<branch>/factory-metrics.json, committed with the step, for
// npm run factory:dashboard (docs/specs/factory.md, Z15 to Z22).

import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import console from "node:console";
import process from "node:process";
import { dirname, join } from "node:path";
import {
  addStep,
  afterTest,
  emptyMetrics,
  lastTestVerdict,
  MAX_CYCLES,
  needsReviewFixes,
  noTokens,
  OUTCOMES,
  readVerdict,
  stepUsage,
  testCycles,
  withOutcome,
  withRun,
} from "./flow.mjs";

const env = process.env;
const repo = env.GITHUB_REPOSITORY;
const temp = env.RUNNER_TEMP ?? "/tmp";
const base = env.BASE || "main";
const statePath = join(temp, "factory-state.json");
const logs = join(temp, "factory-logs");
mkdirSync(logs, { recursive: true });

const CHECKLIST = ["Plan", "Design", "Build", "Test", "Pull request", "Review", "Review fixes"];
const AT_TEST = 3;
const AT_REVIEW_FIXES = 6;
const GAVE_UP = `Test still fails after ${MAX_CYCLES} cycles back to Build. A person needs to look at test-report.md.`;

// The steps in order, and where each starts on the checklist, so a run can start again partway
// (the workflow's "from" input). Steps before FROM are skipped.
const ORDER = ["plan", "design", "build-plan", "build", "test", "pull-request", "review", "review-fix", "finish"];
const AT = {
  plan: 0,
  design: 1,
  "build-plan": 2,
  build: 2,
  test: 3,
  "pull-request": 4,
  review: 5,
  "review-fix": 6,
  finish: 7,
};
const from = env.FROM || "plan";
if (!ORDER.includes(from)) throw new Error(`No stage called ${from}`);
function skipped(step) {
  if (ORDER.indexOf(step) >= ORDER.indexOf(from)) return false;
  console.log(`Skipped: this run starts at ${from}.`);
  return true;
}

// Each stage: its prompt, the session it runs in, the commit it ends with, and the checklist
// item it completes. A new session starts fresh; the others carry on from an earlier stage.
const STAGES = {
  plan: {
    prompt: "1-plan.md",
    session: "plan",
    fresh: true,
    commit: "Plan: intent.md agreed",
    done: 1,
  },
  design: {
    prompt: "2-design.md",
    session: "plan",
    commit: "Design: the spec",
    done: 2,
  },
  "build-plan": {
    prompt: "3-build-plan.md",
    session: "plan",
    commit: "Build: plan.md",
  },
  build: {
    prompt: "4-build.md",
    session: "build",
    fresh: true,
    commit: () => `Build: ${title()}`,
    done: 3,
  },
  // Test and the return to Build are run by the test loop, which commits and marks the checklist.
  test: {
    prompt: "5-test.md",
    session: "build",
  },
  fix: {
    prompt: "4-fix.md",
    session: "build",
    records: "build",
  },
  review: {
    prompt: "6-review.md",
    session: "review",
    fresh: true,
    commit: "Deploy: review",
    done: 6,
  },
  "review-fix": {
    prompt: "7-review-fix.md",
    session: "build",
    commit: "Deploy: review fixes",
  },
  "review-pr": { prompt: "review-pr.md", session: "review-pr", fresh: true },
  merge: {
    prompt: "merge.md",
    session: "merge",
    fresh: true,
    commit: "Fix: after merging main",
  },
};

function loadState() {
  return existsSync(statePath) ? JSON.parse(readFileSync(statePath, "utf8")) : {};
}
function saveState(state) {
  writeFileSync(statePath, JSON.stringify(state, null, 2));
}
function run(cmd, args, options = {}) {
  return execFileSync(cmd, args, {
    encoding: "utf8",
    stdio: ["pipe", "pipe", "inherit"],
    ...options,
  }).trim();
}
function git(...args) {
  return run("git", args);
}
function gh(args, input) {
  return run("gh", args, { input });
}
function title() {
  return (env.ISSUE_TITLE ?? "").replace(/^intent:\s*/i, "");
}
function branch() {
  return env.BRANCH;
}

function metricsPath() {
  return `docs/changes/${branch()}/factory-metrics.json`;
}
function testReportPath() {
  return `docs/changes/${branch()}/test-report.md`;
}
function loadMetrics() {
  if (existsSync(metricsPath())) return JSON.parse(readFileSync(metricsPath(), "utf8"));
  return emptyMetrics({ issue: Number(env.ISSUE_NUMBER), title: title(), branch: branch() });
}
function saveMetrics(metrics) {
  mkdirSync(dirname(metricsPath()), { recursive: true });
  writeFileSync(metricsPath(), `${JSON.stringify(metrics, null, 2)}\n`);
}
function now() {
  return new Date().toISOString();
}
function record(step) {
  saveMetrics(addStep(loadMetrics(), step, now()));
}
function setOutcome(outcome) {
  saveMetrics(withOutcome(loadMetrics(), outcome, now()));
}

// The Test item says how many cycles it has taken (Z3).
function checklistName(name) {
  const cycles = name === "Test" ? testCycles(loadMetrics()) : 0;
  return cycles ? `${name} (${cycles} of ${MAX_CYCLES} cycles back to Build)` : name;
}

function checklist(done, { failed = false, head: givenHead } = {}) {
  const state = loadState();
  const lines = CHECKLIST.map((item, i) => {
    const name = checklistName(item);
    if (i < done) return `- [x] ${name}`;
    if (i === done) return `- [ ] **${name}**${failed ? " (stopped: see the run)" : " (working)"}`;
    return `- [ ] ${name}`;
  });
  const finished = done >= CHECKLIST.length;
  const head =
    givenHead ??
    (finished
      ? `**Factory:** finished on branch \`${branch()}\`. The pull request is ready for a person to review and merge.`
      : `**Factory:** working on this issue on branch \`${branch()}\`.`);
  const body = [head, "", ...lines, "", `[Watch the run](${env.RUN_URL})`].join("\n");
  if (state.commentId) {
    gh(["api", "-X", "PATCH", `repos/${repo}/issues/comments/${state.commentId}`, "-F", "body=@-"], body);
  } else {
    state.commentId = gh(
      ["api", `repos/${repo}/issues/${env.ISSUE_NUMBER}/comments`, "-F", "body=@-", "--jq", ".id"],
      body,
    );
  }
  state.done = done;
  saveState(state);
}

function commitAll(message) {
  git("add", "-A");
  const staged = spawnSync("git", ["diff", "--cached", "--quiet"]).status !== 0;
  if (staged) git("commit", "-q", "-m", message);
  return staged;
}

// The books' checks may not change on any factory branch, once main has them.
// The change that adds them (the books) is the one branch allowed to write them.
function guardProtected() {
  if (!env.PROTECTED) return;
  const onMain = spawnSync("git", ["cat-file", "-e", `origin/${base}:${env.PROTECTED}`]).status === 0;
  if (!onMain) return;
  const changed = spawnSync("git", ["diff", "--quiet", `origin/${base}`, "--", env.PROTECTED]).status !== 0;
  if (changed) {
    console.error(`::error::The factory may not change ${env.PROTECTED}.`);
    process.exit(1);
  }
}

function push() {
  const url = `https://x-access-token:${env.GH_TOKEN}@github.com/${repo}.git`;
  run("git", ["push", "-q", url, `HEAD:refs/heads/${branch()}`]);
}
function pushIfPushed() {
  if (loadState().pushed) push();
}
function commitMetrics(message) {
  git("add", "--", metricsPath());
  const staged = spawnSync("git", ["diff", "--cached", "--quiet"]).status !== 0;
  if (staged) git("commit", "-q", "-m", message);
}

// Runs one stage with Claude Code, and returns what it used (Z18). A stage that fails is recorded
// before the run stops, so its tokens aren't lost (Z14).
function claude(stageName, vars = {}) {
  const started = Date.now();
  const stage = STAGES[stageName];
  const state = loadState();
  state.sessions ??= {};
  state.calls = (state.calls ?? 0) + 1;
  const prompt = promptFor(stage, vars);
  let session;
  if (stage.fresh || !state.sessions[stage.session]) {
    state.sessions[stage.session] = randomUUID();
    session = ["--session-id", state.sessions[stage.session]];
  } else {
    session = ["--resume", state.sessions[stage.session]];
  }
  saveState(state);
  const args = [
    "-p",
    prompt,
    ...session,
    ...(env.CLAUDE_ARGS ?? "").split(" ").filter(Boolean),
    "--append-system-prompt",
    "Run any subagents in the foreground and wait for each to finish before you end your turn. " +
      "You are on one of GitHub's computers, which is much slower than a developer's. When your task asks you to run " +
      "the checks, run npm run check:quick, never npm run check, as the project's CI does (the lead runs the " +
      "end-to-end and speed tests on their own computer). Run no checks your task doesn't ask for.",
    "--output-format",
    "stream-json",
    "--verbose",
  ];
  const log = join(logs, `${String(state.calls).padStart(2, "0")}-${stageName}.jsonl`);
  console.log(`Claude Code: ${stageName}, session ${state.sessions[stage.session]}`);
  const result = spawnSync("claude", args, {
    encoding: "utf8",
    maxBuffer: 1 << 30,
    stdio: ["ignore", "pipe", "inherit"],
  });
  writeFileSync(log, result.stdout ?? "");
  printSummary(result.stdout ?? "");
  const usage = readUsage(stageName, result.stdout);
  if (result.status !== 0) {
    if (isOwnStage(stageName))
      record({ stage: stage.records ?? stageName, ...timed(started), ...usage, stopped: true });
    console.error(`::error::Claude Code stopped with exit code ${result.status} in ${stageName}.`);
    process.exit(result.status ?? 1);
  }
  return usage;
}

function readUsage(stageName, output) {
  const { unread, ...usage } = stepUsage(output);
  if (unread > 0) {
    console.log(
      `::warning::${unread} of ${stageName}'s results had no model_usage_since_last_result, so its tokens are short.`,
    );
  }
  return usage;
}

// Only a ticket's own stages are recorded, never the merging agent's or the review agent's.
function isOwnStage(stageName) {
  return Boolean(env.ISSUE_NUMBER && branch() && (ORDER.includes(stageName) || STAGES[stageName].records));
}

function promptFor(stage, vars) {
  let prompt = readFileSync(join(import.meta.dirname, stage.prompt), "utf8")
    .replaceAll("{{BRANCH}}", branch() ?? "")
    .replaceAll("{{INTENT}}", env.ISSUE_BODY ?? "")
    .replaceAll("{{BASE}}", base);
  for (const [name, value] of Object.entries(vars)) prompt = prompt.replaceAll(`{{${name}}}`, value);
  return prompt;
}

function printSummary(output) {
  const last = output.trim().split("\n").filter(Boolean).pop();
  try {
    const summary = JSON.parse(last);
    console.log(`Done in ${Math.round((summary.duration_ms ?? 0) / 60000)} min, ${summary.num_turns} turns.`);
    console.log(summary.result ?? "");
  } catch {
    console.log("No summary in the output.");
  }
}

function timed(started) {
  return { started_at: new Date(started).toISOString(), duration_ms: Date.now() - started };
}

// One stage: Claude Code, its step recorded, its commit, and its place on the checklist.
function runStage(stageName, { vars, message } = {}) {
  const stage = STAGES[stageName];
  const started = Date.now();
  const usage = claude(stageName, vars);
  record({ stage: stage.records ?? stageName, ...timed(started), ...usage });
  guardProtected();
  commitAll(message ?? (typeof stage.commit === "function" ? stage.commit() : stage.commit));
  pushIfPushed();
  if (stage.done !== undefined && env.ISSUE_NUMBER) checklist(stage.done);
}

// The factory runs the checks itself, so an agent's word can't pass a failing check (Z5).
function runChecks(attempt) {
  const result = spawnSync("npm", ["run", "check:quick"], {
    encoding: "utf8",
    maxBuffer: 1 << 30,
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...env, FORCE_COLOR: "0", NO_COLOR: "1" },
  });
  const output = `${result.stdout ?? ""}${result.stderr ?? ""}`;
  const log = join(logs, `checks-${attempt}.log`);
  writeFileSync(log, output);
  console.log(lastLines(output, 40));
  return { passed: result.status === 0, output, log };
}

function lastLines(text, count) {
  return text.trimEnd().split("\n").slice(-count).join("\n");
}

function failedChecksReport(checks) {
  return [
    "Verdict: failed",
    "",
    "npm run check:quick failed, so ui-check didn't run. The end of its output:",
    "",
    "```",
    lastLines(checks.output, 80),
    "```",
    "",
  ].join("\n");
}

// One Test: the checks, then ui-check if they pass, recorded with its verdict (Z5, Z6).
function runTest() {
  const started = Date.now();
  const attempt = loadMetrics().steps.filter((step) => step.stage === "test").length + 1;
  rmSync(testReportPath(), { force: true });
  const checks = runChecks(attempt);
  let usage = { tokens: noTokens(), cost_usd: 0, turns: 0, models: [] };
  if (checks.passed) usage = claude("test");
  else writeFileSync(testReportPath(), failedChecksReport(checks));
  const verdict = readVerdict(existsSync(testReportPath()) ? readFileSync(testReportPath(), "utf8") : "");
  record({ stage: "test", ...timed(started), ...usage, verdict });
  guardProtected();
  return { verdict, checks };
}

// Test, and back to Build while it fails, until it passes or the cycles run out (Z7 to Z9).
// Returns whether it passed.
function testLoop(atStage) {
  for (;;) {
    const { verdict, checks } = runTest();
    const cyclesUsed = testCycles(loadMetrics());
    const next = afterTest({ verdict, cyclesUsed });
    if (next === "go on") {
      commitAll("Test: checks and ui-check");
      pushIfPushed();
      return true;
    }
    if (next === "give up") {
      setOutcome(OUTCOMES.testsFailing);
      commitAll(`Test: still failing after ${MAX_CYCLES} cycles back to Build`);
      pushIfPushed();
      const state = loadState();
      state.gaveUp = true;
      saveState(state);
      checklist(atStage, { failed: true, head: `**Factory:** stopped on branch \`${branch()}\`. ${GAVE_UP}` });
      return false;
    }
    const cycle = `cycle ${cyclesUsed + 1} of ${MAX_CYCLES}`;
    commitAll(`Test: failed, back to Build (${cycle})`);
    pushIfPushed();
    runStage("fix", { vars: { CHECKS_LOG: checks.log }, message: `Build: fixes from Test (${cycle})` });
    checklist(atStage);
  }
}

// Gave up in this run, or in an earlier one whose last Test failed (Z9).
function hasGivenUp() {
  return Boolean(loadState().gaveUp) || lastTestVerdict(loadMetrics()) === "failed";
}

function gaveUp() {
  if (!hasGivenUp()) return false;
  console.log(`Skipped: ${GAVE_UP}`);
  return true;
}

const [command, arg] = process.argv.slice(2);

if (command === "start") {
  if (from !== "plan") {
    // Starting again partway: carry on with the issue's checklist, and push from the start if
    // the pull request already exists.
    const state = loadState();
    const mine = gh([
      "api",
      `repos/${repo}/issues/${env.ISSUE_NUMBER}/comments`,
      "--paginate",
      "--jq",
      '.[] | select(.user.login == "github-actions[bot]" and (.body | startswith("**Factory:**"))) | .id',
    ]);
    const ids = mine.split("\n").filter(Boolean);
    if (ids.length) state.commentId = ids[ids.length - 1];
    state.pushed = ORDER.indexOf(from) > ORDER.indexOf("pull-request");
    saveState(state);
  }
  saveMetrics(withRun(loadMetrics(), env.RUN_URL, now()));
  checklist(AT[from]);
} else if (command === "stage") {
  if (!STAGES[arg]) throw new Error(`No stage called ${arg}`);
  if (ORDER.includes(arg) && skipped(arg)) process.exit(0);
  if (arg === "review" && gaveUp()) process.exit(0);
  runStage(arg);
} else if (command === "test") {
  if (skipped("test")) process.exit(0);
  checklist(AT_TEST);
  if (testLoop(AT_TEST)) checklist(AT_TEST + 1);
} else if (command === "review-fix") {
  if (skipped("review-fix") || gaveUp()) process.exit(0);
  const reviewPath = `docs/changes/${branch()}/review.md`;
  if (!needsReviewFixes(existsSync(reviewPath) ? readFileSync(reviewPath, "utf8") : "")) {
    // finish marks the checklist done, once the pull request is ready (Z13).
    console.log("Skipped: the review found no Important findings (Z12).");
    process.exit(0);
  }
  checklist(AT_REVIEW_FIXES);
  runStage("review-fix");
  testLoop(AT_REVIEW_FIXES);
} else if (command === "pull-request") {
  if (skipped("pull-request")) process.exit(0);
  const started = Date.now();
  push();
  const state = loadState();
  state.pushed = true;
  saveState(state);
  const intentPath = `docs/changes/${branch()}/intent.md`;
  const intent = existsSync(intentPath) ? readFileSync(intentPath, "utf8") : "";
  const next = hasGivenUp() ? GAVE_UP : "A review by a second agent and its fixes follow.";
  const body = `Built by the factory from #${env.ISSUE_NUMBER}. ${next}\n\n${intent}`;
  gh(
    [
      "pr",
      "create",
      "--draft",
      "--base",
      base,
      "--head",
      branch(),
      "--title",
      title(),
      "--label",
      "factory",
      "--body-file",
      "-",
    ],
    body,
  );
  // Committed with the next step, or by finish.
  record({ stage: "pull-request", ...timed(started), turns: 0, tokens: noTokens(), cost_usd: 0, models: [] });
  if (!hasGivenUp()) checklist(5);
} else if (command === "post-review") {
  if (skipped("review") || gaveUp()) process.exit(0);
  const reviewPath = `docs/changes/${branch()}/review.md`;
  const review = existsSync(reviewPath) ? readFileSync(reviewPath, "utf8") : "The reviewer wrote no report.";
  gh(["pr", "comment", branch(), "--body-file", "-"], `**Review by a second agent, in a fresh session:**\n\n${review}`);
} else if (command === "finish") {
  if (hasGivenUp()) {
    // Left as a draft with no passing status, for a person to look at (Z9).
    setOutcome(OUTCOMES.testsFailing);
    commitMetrics("Factory: tests still failing");
    push();
    gh(["pr", "comment", branch(), "--body", `**Factory:** ${GAVE_UP}`]);
    process.exit(0);
  }
  setOutcome(OUTCOMES.ready);
  commitMetrics("Factory: ready for review");
  push();
  gh(["pr", "ready", branch()]);
  const sha = git("rev-parse", "HEAD");
  gh([
    "api",
    `repos/${repo}/statuses/${sha}`,
    "-f",
    "state=success",
    "-f",
    "context=factory / npm run check:quick",
    "-f",
    "description=Passed in the factory's last stage",
  ]);
  checklist(CHECKLIST.length);
} else if (command === "merge") {
  claude("merge");
  if (existsSync(".git/MERGE_HEAD")) {
    git("add", "-A");
    git("commit", "-q", "--no-edit");
  }
  guardProtected();
  commitAll(STAGES.merge.commit);
  push();
  const sha = git("rev-parse", "HEAD");
  gh([
    "api",
    `repos/${repo}/statuses/${sha}`,
    "-f",
    "state=success",
    "-f",
    "context=factory / npm run check:quick",
    "-f",
    "description=Passed after merging main",
  ]);
  gh([
    "pr",
    "comment",
    branch(),
    "--body",
    `The merging agent merged ${base} into this branch, and npm run check:quick passes.`,
  ]);
} else if (command === "review-pr") {
  claude("review-pr");
  const report = existsSync("review-report.md")
    ? readFileSync("review-report.md", "utf8")
    : "The reviewer wrote no report.";
  gh(["pr", "comment", env.PR_NUMBER, "--body-file", "-"], `**Review agent:**\n\n${report}`);
} else if (command === "failed") {
  const state = loadState();
  if (env.ISSUE_NUMBER && state.commentId) checklist(state.done ?? 0, { failed: true });
  // Only the steps so far, not a stage's half-done work, then the branch, so they aren't lost (Z14).
  if (branch() && existsSync(metricsPath())) {
    setOutcome(OUTCOMES.stopped);
    commitMetrics("Factory: stopped");
    push();
  }
} else if (command === "output-branch") {
  appendFileSync(env.GITHUB_ENV, `BRANCH=${arg}\n`);
} else {
  console.error(
    "Usage: factory.mjs start | stage <name> | test | pull-request | post-review | review-fix | finish | merge | review-pr | failed",
  );
  process.exit(1);
}
