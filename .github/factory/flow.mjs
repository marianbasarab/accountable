// What the factory decides and records, kept apart from git, GitHub and Claude Code so it can be
// tested, and so the dashboard counts hops and cycles by the same rules (docs/specs/factory.md).

export const MAX_CYCLES = 3;

// Each stage's place in the order (Z21). Review fixes is Build's work again, so it shares Build's
// place, and a hop from Review to it goes back.
export const STAGES = [
  { id: "plan", name: "Plan", place: 1 },
  { id: "design", name: "Design", place: 2 },
  { id: "build-plan", name: "Build: plan.md", place: 3 },
  { id: "build", name: "Build", place: 4 },
  { id: "test", name: "Test", place: 5 },
  { id: "pull-request", name: "Pull request", place: 6 },
  { id: "review", name: "Review", place: 7 },
  { id: "review-fix", name: "Review fixes", place: 4 },
];

const PLACES = Object.fromEntries(STAGES.map((stage) => [stage.id, stage.place]));

export const OUTCOMES = {
  working: "Working",
  ready: "Ready for review",
  testsFailing: "Tests failing",
  stopped: "Stopped",
};

export function stageName(id) {
  return STAGES.find((stage) => stage.id === id)?.name ?? id;
}

export function noTokens() {
  return { input: 0, output: 0, cache_read: 0, cache_write: 0 };
}

export function totalTokens(tokens) {
  return tokens.input + tokens.output + tokens.cache_read + tokens.cache_write;
}

function parseEvent(line) {
  try {
    return JSON.parse(line);
  } catch {
    return null;
  }
}

// A stage's own share, from Claude Code's stream-json output (Z18). Each result event's
// model_usage_since_last_result is what was used since the one before, subagents included, whereas
// modelUsage and total_cost_usd add up the whole session, which a resumed stage shares. A result
// event without it is counted in unread, so a change in Claude Code's output can't pass as zero.
export function stepUsage(streamJson) {
  const tokens = noTokens();
  const models = new Set();
  let cost = 0;
  let turns = 0;
  let unread = 0;
  for (const line of (streamJson ?? "").split("\n")) {
    const event = parseEvent(line.trim());
    if (event?.type !== "result") continue;
    turns += event.num_turns ?? 0;
    if (!event.model_usage_since_last_result) unread += 1;
    for (const [model, usage] of Object.entries(event.model_usage_since_last_result ?? {})) {
      models.add(model);
      tokens.input += usage.inputTokens ?? 0;
      tokens.output += usage.outputTokens ?? 0;
      tokens.cache_read += usage.cacheReadInputTokens ?? 0;
      tokens.cache_write += usage.cacheCreationInputTokens ?? 0;
      cost += usage.costUSD ?? 0;
    }
  }
  return { tokens, cost_usd: Math.round(cost * 1e6) / 1e6, turns, models: [...models].sort(), unread };
}

function firstLine(text) {
  return (text ?? "")
    .split("\n")
    .map((line) => line.trim())
    .find(Boolean);
}

// Anything but an exact "Verdict: passed" fails, so a missing report can't pass (Z6).
export function readVerdict(report) {
  return firstLine(report)?.toLowerCase() === "verdict: passed" ? "passed" : "failed";
}

export function importantFindings(review) {
  const match = /^important findings:\s*(\d+)$/i.exec(firstLine(review) ?? "");
  return match ? Number(match[1]) : null;
}

// Without the count, the fixes run, to be safe (Z12).
export function needsReviewFixes(review) {
  return importantFindings(review) !== 0;
}

export function afterTest({ verdict, cyclesUsed, maxCycles = MAX_CYCLES }) {
  if (verdict === "passed") return "go on";
  return cyclesUsed < maxCycles ? "back to build" : "give up";
}

export function isCycle(from, to) {
  return PLACES[to.stage] < PLACES[from.stage];
}

// The trips from Test back to Build so far, across every run of the ticket (Z8).
export function testCycles(metrics) {
  return metrics.steps.filter((step, i) => i > 0 && step.stage === "build" && metrics.steps[i - 1].stage === "test")
    .length;
}

// The last Test's verdict, which says whether the ticket gave up, even in a run started again (Z9).
export function lastTestVerdict(metrics) {
  return metrics.steps.findLast((step) => step.stage === "test")?.verdict ?? null;
}

export function emptyMetrics({ issue, title, branch }) {
  return {
    version: 1,
    issue,
    title,
    branch,
    runs: [],
    updated_at: null,
    outcome: OUTCOMES.working,
    max_cycles: MAX_CYCLES,
    steps: [],
  };
}

export function withRun(metrics, runUrl, now) {
  const runs = metrics.runs.includes(runUrl) ? metrics.runs : [...metrics.runs, runUrl];
  return { ...metrics, runs, updated_at: now, outcome: OUTCOMES.working };
}

export function addStep(metrics, step, now) {
  return { ...metrics, updated_at: now, steps: [...metrics.steps, step] };
}

export function withOutcome(metrics, outcome, now) {
  return { ...metrics, updated_at: now, outcome };
}

// Hops, cycles, and tokens and cost by stage and in all, for one ticket (Z21, Z27).
export function summarize(metrics) {
  const steps = metrics.steps ?? [];
  const byStage = Object.fromEntries(STAGES.map((stage) => [stage.id, { tokens: 0, cost_usd: 0 }]));
  let tokens = 0;
  let cost = 0;
  let duration = 0;
  let cycles = 0;
  steps.forEach((step, i) => {
    const stepTokens = totalTokens(step.tokens ?? noTokens());
    byStage[step.stage] ??= { tokens: 0, cost_usd: 0 };
    byStage[step.stage].tokens += stepTokens;
    byStage[step.stage].cost_usd += step.cost_usd ?? 0;
    tokens += stepTokens;
    cost += step.cost_usd ?? 0;
    duration += step.duration_ms ?? 0;
    if (i > 0 && isCycle(steps[i - 1], step)) cycles += 1;
  });
  return {
    hops: Math.max(steps.length - 1, 0),
    cycles,
    tokens,
    cost_usd: cost,
    duration_ms: duration,
    byStage,
  };
}
