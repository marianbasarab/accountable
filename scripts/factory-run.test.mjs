// Runs .github/factory/factory.mjs step by step, as factory.yml does, in a throwaway repo, with
// stand-ins for claude, npm, gh and git push, so nothing reaches GitHub or a model (Z3 to Z14).

import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const FACTORY = path.join(import.meta.dirname, "..", ".github", "factory", "factory.mjs");
const REAL_GIT = execFileSync("sh", ["-c", "command -v git"], { encoding: "utf8" }).trim();
const GAVE_UP = "Test still fails after 3 cycles back to Build.";

// Only folders mkdtempSync made for this file are ever removed.
const made = [];
afterEach(() => made.splice(0).forEach((folder) => rmSync(folder, { recursive: true, force: true })));

function script(folder, name, body) {
  const file = path.join(folder, name);
  writeFileSync(file, `#!/bin/sh\n${body}\n`);
  chmodSync(file, 0o755);
}

// The stand-ins log what they're asked to the calls file. claude answers by the stage its prompt
// names, writing what that stage writes, and npm's checks fail the first CHECK_FAILS times.
function standIns(bin, work) {
  script(bin, "git", `if [ "$1" = push ]; then echo "push" >> "${work}/calls"; exit 0; fi\nexec "${REAL_GIT}" "$@"`);
  script(
    bin,
    "gh",
    `body=$(cat)
head=$("${REAL_GIT}" log -1 --format=%s 2>/dev/null)
printf '%s\\t%s\\t%s\\n' "$head" "$*" "$(printf '%s' "$body" | head -1)" >> "${work}/calls"
case "$*" in api*comments*) case "$*" in *PATCH*) ;; *) echo 123 ;; esac ;; esac
exit 0`,
  );
  script(
    bin,
    "npm",
    `n=$(cat "${work}/checks" 2>/dev/null || echo 0); n=$((n+1)); echo $n > "${work}/checks"
echo "checks $n" >> "${work}/calls"
if [ "$n" -le "$CHECK_FAILS" ]; then echo "FAILED test_paid_only"; exit 1; fi
echo "All tests passed"`,
  );
  script(
    bin,
    "claude",
    `dir="docs/changes/$BRANCH"; mkdir -p "$dir"
case "$2" in
  *"ui-check subagent"*) kind=test; printf 'Verdict: passed\\n' > "$dir/test-report.md" ;;
  *"reviewer subagent"*) kind=review; printf 'Important findings: %s\\n' "$REVIEW_FINDINGS" > "$dir/review.md" ;;
  *"Test found problems"*) kind=fix; echo fix >> "$dir/work.txt" ;;
  *"Fix the Important findings"*) kind=review-fix; echo fix >> "$dir/work.txt" ;;
  *) kind=other; date +%N >> "$dir/work.txt" ;;
esac
echo "claude $kind" >> "${work}/calls"
echo '{"type":"result","num_turns":2,"model_usage_since_last_result":{"claude-sonnet-5-5":{"inputTokens":1,"outputTokens":100,"cacheReadInputTokens":1000,"cacheCreationInputTokens":10,"costUSD":0.01}}}'
exit "\${CLAUDE_EXIT:-0}"`,
  );
}

function setUp({ checkFails = 0, reviewFindings = 1 } = {}) {
  const work = mkdtempSync(path.join(tmpdir(), "factory-run-"));
  made.push(work);
  const bin = path.join(work, "bin");
  const repo = path.join(work, "repo");
  mkdirSync(bin);
  mkdirSync(repo);
  standIns(bin, work);
  const git = (...args) => execFileSync(REAL_GIT, args, { cwd: repo, stdio: "ignore" });
  git("init", "-q", "-b", "main");
  git("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "--allow-empty", "-m", "base");
  git("update-ref", "refs/remotes/origin/main", "HEAD");
  git("switch", "-q", "-c", "paid-invoices");
  git("config", "user.name", "factory");
  git("config", "user.email", "factory@example.com");
  const env = {
    ...process.env,
    PATH: `${bin}${path.delimiter}${process.env.PATH}`,
    RUNNER_TEMP: path.join(work, "runner"),
    GITHUB_REPOSITORY: "o/r",
    BRANCH: "paid-invoices",
    ISSUE_NUMBER: "4",
    ISSUE_TITLE: "Paid invoices",
    ISSUE_BODY: "The intent",
    RUN_URL: "https://github.com/o/r/actions/runs/9",
    GH_TOKEN: "x",
    BASE: "main",
    CHECK_FAILS: String(checkFails),
    REVIEW_FINDINGS: String(reviewFindings),
  };
  mkdirSync(env.RUNNER_TEMP);
  const factory = (args, extra = {}) =>
    spawnSync("node", [FACTORY, ...args], { cwd: repo, env: { ...env, ...extra }, encoding: "utf8" });
  const run = (...commands) => {
    for (const command of commands) {
      const result = factory(command.split(" "));
      if (result.status !== 0) throw new Error(`${command} failed: ${result.stderr}`);
    }
  };
  return {
    repo,
    env,
    factory,
    run,
    commits: () =>
      execFileSync(REAL_GIT, ["log", "--reverse", "--format=%s"], { cwd: repo, encoding: "utf8" })
        .trim()
        .split("\n")
        .slice(1),
    calls: () => readFileSync(path.join(work, "calls"), "utf8").trim().split("\n"),
    metrics: () =>
      JSON.parse(
        execFileSync(REAL_GIT, ["show", "HEAD:docs/changes/paid-invoices/factory-metrics.json"], {
          cwd: repo,
          encoding: "utf8",
        }),
      ),
  };
}

const WHOLE_RUN = [
  "start",
  "stage plan",
  "stage design",
  "stage build-plan",
  "stage build",
  "test",
  "pull-request",
  "stage review",
  "post-review",
  "review-fix",
  "finish",
];

function path_(metrics) {
  return metrics.steps.map((step) => step.stage + (step.verdict ? `(${step.verdict})` : ""));
}

describe("a factory run", () => {
  it("goes back to Build after a failed Test, and runs Test again after review fixes (Z7, Z8, Z12, Z13)", () => {
    const factory = setUp({ checkFails: 1, reviewFindings: 1 });
    factory.run(...WHOLE_RUN);

    expect(factory.commits()).toEqual([
      "Plan: intent.md agreed",
      "Design: the spec",
      "Build: plan.md",
      "Build: Paid invoices",
      "Test: failed, back to Build (cycle 1 of 3)",
      "Build: fixes from Test (cycle 1 of 3)",
      "Test: checks and ui-check",
      "Deploy: review",
      "Deploy: review fixes",
      "Test: checks and ui-check",
      "Factory: ready for review",
    ]);
    const metrics = factory.metrics();
    expect(metrics.outcome).toBe("Ready for review");
    expect(path_(metrics)).toEqual([
      "plan",
      "design",
      "build-plan",
      "build",
      "test(failed)",
      "build",
      "test(passed)",
      "pull-request",
      "review",
      "review-fix",
      "test(passed)",
    ]);
    // A step with an agent has its tokens. The failed Test, whose checks failed, has none.
    expect(metrics.steps[0].tokens).toEqual({ input: 1, output: 100, cache_read: 1000, cache_write: 10 });
    expect(metrics.steps[4].tokens.output).toBe(0);

    const calls = factory.calls();
    expect(calls.filter((call) => call.includes("pr ready"))).toHaveLength(1);
    // The issue says finished only once the last Test has passed and the outcome is committed.
    const finished = calls.filter((call) => call.includes("**Factory:** finished"));
    expect(finished.length).toBeGreaterThan(0);
    expect(finished.every((call) => call.startsWith("Factory: ready for review\t"))).toBe(true);
    expect(calls.some((call) => call.includes("Test (1 of 3 cycles back to Build)"))).toBe(false);
  });

  it("skips Review fixes when the review found nothing (Z12)", () => {
    const factory = setUp({ checkFails: 0, reviewFindings: 0 });
    factory.run(...WHOLE_RUN);
    expect(path_(factory.metrics())).toEqual([
      "plan",
      "design",
      "build-plan",
      "build",
      "test(passed)",
      "pull-request",
      "review",
    ]);
    expect(factory.calls()).not.toContain("claude review-fix");
  });

  it("gives up after three cycles: a draft, no review, and a note for a person (Z9)", () => {
    const factory = setUp({ checkFails: 99 });
    factory.run(...WHOLE_RUN);

    expect(factory.commits().slice(-3)).toEqual([
      "Build: fixes from Test (cycle 3 of 3)",
      "Test: still failing after 3 cycles back to Build",
      "Factory: tests still failing",
    ]);
    const metrics = factory.metrics();
    expect(metrics.outcome).toBe("Tests failing");
    expect(path_(metrics).filter((stage) => stage === "test(failed)")).toHaveLength(4);
    expect(path_(metrics).at(-1)).toBe("pull-request");

    const calls = factory.calls();
    expect(calls).not.toContain("claude review");
    expect(calls.some((call) => call.includes("pr ready"))).toBe(false);
    expect(calls.some((call) => call.includes("statuses"))).toBe(false);
    expect(calls.some((call) => call.includes("pr comment") && call.includes(GAVE_UP))).toBe(true);
    expect(calls.some((call) => call.includes("pr create") && call.includes(GAVE_UP))).toBe(true);
  });

  it("doesn't mark a ticket ready when started again from finish after it gave up (Z9, Z14)", () => {
    const factory = setUp({ checkFails: 99 });
    factory.run(...WHOLE_RUN);
    // A new run keeps nothing of the old one's state but the branch.
    const restart = { RUNNER_TEMP: path.join(factory.env.RUNNER_TEMP, "again"), FROM: "finish" };
    mkdirSync(restart.RUNNER_TEMP);
    expect(factory.factory(["start"], restart).status).toBe(0);
    expect(factory.factory(["finish"], restart).status).toBe(0);
    expect(factory.calls().some((call) => call.includes("pr ready"))).toBe(false);
  });

  it("commits and pushes the steps so far when a stage stops (Z14)", () => {
    const factory = setUp();
    factory.run("start", "stage plan");
    const stopped = factory.factory(["stage", "design"], { CLAUDE_EXIT: "1" });
    expect(stopped.status).toBe(1);
    expect(factory.factory(["failed"]).status).toBe(0);

    expect(factory.commits().at(-1)).toBe("Factory: stopped");
    const metrics = factory.metrics();
    expect(metrics.outcome).toBe("Stopped");
    expect(metrics.steps.map((step) => [step.stage, Boolean(step.stopped)])).toEqual([
      ["plan", false],
      ["design", true],
    ]);
    expect(factory.calls()).toContain("push");
    // Only the steps are committed, not the stopped stage's half-done work.
    expect(
      execFileSync(REAL_GIT, ["show", "--name-only", "--format=", "HEAD"], {
        cwd: factory.repo,
        encoding: "utf8",
      }).trim(),
    ).toBe("docs/changes/paid-invoices/factory-metrics.json");
  });
});
