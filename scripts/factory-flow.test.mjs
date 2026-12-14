import { describe, expect, it } from "vitest";
import {
  addStep,
  afterTest,
  emptyMetrics,
  importantFindings,
  lastTestVerdict,
  needsReviewFixes,
  readVerdict,
  stepUsage,
  summarize,
  testCycles,
  withRun,
} from "../.github/factory/flow.mjs";

// One result event as Claude Code writes it in stream-json: the session's running totals in
// modelUsage, and what was used since the last result in model_usage_since_last_result.
function result({ since, sessionSoFar = since, turns = 3 }) {
  return JSON.stringify({
    type: "result",
    subtype: "success",
    num_turns: turns,
    total_cost_usd: 99,
    modelUsage: sessionSoFar,
    model_usage_since_last_result: since,
  });
}

function usage(input, output, cacheRead, cacheWrite, cost) {
  return {
    inputTokens: input,
    outputTokens: output,
    cacheReadInputTokens: cacheRead,
    cacheCreationInputTokens: cacheWrite,
    costUSD: cost,
  };
}

function step(stage, tokens = 0, extra = {}) {
  return {
    stage,
    tokens: { input: 0, output: tokens, cache_read: 0, cache_write: 0 },
    cost_usd: tokens / 1000,
    duration_ms: 1000,
    ...extra,
  };
}

function ticket(...stages) {
  return stages.reduce((metrics, stage) => addStep(metrics, step(stage, 100), "now"), emptyMetrics({}));
}

describe("a step's tokens (Z18)", () => {
  it("adds up what each result event used since the last, not the session's running totals", () => {
    const output = [
      JSON.stringify({ type: "system", subtype: "init" }),
      JSON.stringify({ type: "assistant", message: { usage: { output_tokens: 7 } } }),
      result({
        since: { "claude-sonnet-5-5": usage(10, 200, 3000, 400, 0.5) },
        sessionSoFar: { "claude-sonnet-5-5": usage(99, 9999, 99999, 9999, 9) },
        turns: 5,
      }),
      result({
        since: {
          "claude-sonnet-5-5": usage(1, 20, 300, 40, 0.25),
          "claude-haiku-5-5": usage(2, 30, 500, 60, 0.125),
        },
        turns: 2,
      }),
    ].join("\n");

    expect(stepUsage(output)).toEqual({
      tokens: { input: 13, output: 250, cache_read: 3800, cache_write: 500 },
      cost_usd: 0.875,
      turns: 7,
      models: ["claude-haiku-5-5", "claude-sonnet-5-5"],
      unread: 0,
    });
  });

  it("reads the model usage, which counts subagents, not the result's own usage, which leaves them out", () => {
    const review = JSON.stringify({
      type: "result",
      num_turns: 4,
      usage: { input_tokens: 6, output_tokens: 2442 },
      model_usage_since_last_result: { "claude-sonnet-5-5": usage(36, 11683, 841905, 96000, 0.4591465) },
    });
    expect(stepUsage(review).tokens.output).toBe(11683);
  });

  it("gives no tokens when there's no result event, or the output isn't JSON", () => {
    expect(stepUsage("not json\n{}\n")).toEqual({
      tokens: { input: 0, output: 0, cache_read: 0, cache_write: 0 },
      cost_usd: 0,
      turns: 0,
      models: [],
      unread: 0,
    });
    expect(stepUsage(undefined).turns).toBe(0);
  });

  it("counts a result event without its usage as unread, so missing tokens can be warned about", () => {
    const output = [
      result({ since: { "claude-sonnet-5-5": usage(1, 10, 100, 10, 0.01) } }),
      JSON.stringify({ type: "result", num_turns: 2, modelUsage: { "claude-sonnet-5-5": usage(9, 9, 9, 9, 9) } }),
    ].join("\n");
    expect(stepUsage(output)).toMatchObject({ unread: 1, turns: 5, tokens: { output: 10 } });
  });
});

describe("Test's verdict and Review's count (Z6, Z11, Z12)", () => {
  it("passes only on Verdict: passed as the first line", () => {
    expect(readVerdict("Verdict: passed\n\nNothing found.")).toBe("passed");
    expect(readVerdict("\n  verdict: PASSED  \n")).toBe("passed");
    expect(readVerdict("Verdict: failed\n- The Paid page is empty")).toBe("failed");
    expect(readVerdict("Everything passed.\nVerdict: passed")).toBe("failed");
    expect(readVerdict("")).toBe("failed");
    expect(readVerdict(undefined)).toBe("failed");
  });

  it("runs review fixes unless the review counts no Important findings", () => {
    expect(importantFindings("Important findings: 2\n\n## Important")).toBe(2);
    expect(needsReviewFixes("Important findings: 0\n\nNo problems.")).toBe(false);
    expect(needsReviewFixes("Important findings: 1")).toBe(true);
    expect(needsReviewFixes("## Review\nImportant findings: 0")).toBe(true);
    expect(needsReviewFixes(undefined)).toBe(true);
  });
});

describe("whether a ticket gave up (Z9)", () => {
  it("goes by the last Test's verdict", () => {
    expect(lastTestVerdict(ticket("build"))).toBeNull();
    const failedThenPassed = addStep(
      addStep(emptyMetrics({}), step("test", 0, { verdict: "failed" }), "t1"),
      step("test", 0, { verdict: "passed" }),
      "t2",
    );
    expect(lastTestVerdict(failedThenPassed)).toBe("passed");
    expect(lastTestVerdict(addStep(failedThenPassed, step("test", 0, { verdict: "failed" }), "t3"))).toBe("failed");
  });
});

describe("after Test (Z8, Z9)", () => {
  it("goes on when Test passed, whatever cycles were used", () => {
    expect(afterTest({ verdict: "passed", cyclesUsed: 3 })).toBe("go on");
  });

  it("goes back to Build while a cycle is left, and gives up after three", () => {
    expect(afterTest({ verdict: "failed", cyclesUsed: 0 })).toBe("back to build");
    expect(afterTest({ verdict: "failed", cyclesUsed: 2 })).toBe("back to build");
    expect(afterTest({ verdict: "failed", cyclesUsed: 3 })).toBe("give up");
  });

  it("counts only the trips from Test back to Build, across the ticket's runs", () => {
    const metrics = ticket("build", "test", "build", "test", "pull-request", "review", "review-fix", "test", "build");
    expect(testCycles(metrics)).toBe(2);
  });
});

describe("hops and cycles (Z21)", () => {
  it("has a hop between each pair of steps, and a cycle for each hop back", () => {
    const metrics = ticket(
      "plan",
      "design",
      "build-plan",
      "build",
      "test",
      "build",
      "test",
      "pull-request",
      "review",
      "review-fix",
      "test",
    );
    const summary = summarize(metrics);
    expect(summary.hops).toBe(10);
    // Test → Build and Review → Review fixes go back. Build → Test and Review fixes → Test don't.
    expect(summary.cycles).toBe(2);
  });

  it("has no cycles when every stage ran once, in order", () => {
    const summary = summarize(ticket("plan", "design", "build-plan", "build", "test", "pull-request", "review"));
    expect(summary).toMatchObject({ hops: 6, cycles: 0 });
  });

  it("has no hops for a ticket with one step or none", () => {
    expect(summarize(ticket("plan")).hops).toBe(0);
    expect(summarize(emptyMetrics({})).hops).toBe(0);
  });
});

describe("tokens by stage (Z27)", () => {
  it("adds every step of a stage together, a return to Build counted in Build", () => {
    let metrics = emptyMetrics({ issue: 3, title: "Paid invoices", branch: "paid-invoices" });
    metrics = addStep(metrics, step("build", 1000), "t1");
    metrics = addStep(metrics, step("test", 0, { verdict: "failed" }), "t2");
    metrics = addStep(
      metrics,
      {
        ...step("build", 0),
        tokens: { input: 5, output: 300, cache_read: 4000, cache_write: 200 },
        cost_usd: 0.5,
      },
      "t3",
    );
    const summary = summarize(metrics);
    expect(summary.byStage.build).toEqual({ tokens: 5505, cost_usd: 1.5 });
    expect(summary.byStage.test).toEqual({ tokens: 0, cost_usd: 0 });
    expect(summary.byStage.plan).toEqual({ tokens: 0, cost_usd: 0 });
    expect(summary.tokens).toBe(5505);
    expect(summary.cost_usd).toBe(1.5);
    expect(summary.duration_ms).toBe(3000);
    expect(metrics.updated_at).toBe("t3");
  });

  it("adds a run's link once, and sets the ticket working again", () => {
    let metrics = emptyMetrics({ issue: 3 });
    metrics = withRun(metrics, "https://github.com/o/r/actions/runs/1", "t1");
    metrics = withRun({ ...metrics, outcome: "Stopped" }, "https://github.com/o/r/actions/runs/1", "t2");
    expect(metrics.runs).toEqual(["https://github.com/o/r/actions/runs/1"]);
    expect(metrics.outcome).toBe("Working");
  });
});
