import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { STAGES, summarize } from "../.github/factory/flow.mjs";
import { buildPage, findTickets, writeDashboard } from "./factory-dashboard.mjs";
import { formatCost, formatDuration, formatTokens, renderDashboard } from "./factory-dashboard-view.mjs";

// Only folders mkdtempSync made for this file are ever removed.
const made = [];
function throwaway(prefix) {
  const folder = mkdtempSync(path.join(tmpdir(), prefix));
  made.push(folder);
  return folder;
}
afterEach(() => made.splice(0).forEach((folder) => rmSync(folder, { recursive: true, force: true })));

function step(stage, output, extra = {}) {
  return {
    stage,
    started_at: "2026-12-14T10:00:00.000Z",
    duration_ms: 65_000,
    turns: 3,
    tokens: { input: 10, output, cache_read: output * 10, cache_write: 100 },
    cost_usd: output / 10_000,
    models: ["claude-sonnet-5-5"],
    ...extra,
  };
}

function metrics({ issue, title, updated = "2026-12-14T10:00:00.000Z", steps }) {
  return {
    version: 1,
    issue,
    title,
    branch: title.toLowerCase().replaceAll(" ", "-"),
    runs: [`https://github.com/o/r/actions/runs/${issue}`],
    updated_at: updated,
    outcome: "Ready for review",
    max_cycles: 3,
    steps,
  };
}

const BOOKS = metrics({
  issue: 1,
  title: "Books",
  steps: [step("plan", 1000), step("build", 9000), step("test", 500, { verdict: "passed" })],
});
const PAID = metrics({
  issue: 4,
  title: "Paid invoices",
  steps: [
    step("build", 2000),
    step("test", 0, { verdict: "failed" }),
    step("build", 700),
    step("test", 300, { verdict: "passed" }),
    step("pull-request", 0),
    step("review", 400),
    step("review-fix", 100),
    step("test", 300, { verdict: "passed" }),
  ],
});

function git(cwd, ...args) {
  execFileSync("git", args, { cwd, stdio: "ignore" });
}

function writeMetrics(root, data) {
  const folder = path.join(root, "docs", "changes", data.branch);
  mkdirSync(folder, { recursive: true });
  writeFileSync(path.join(folder, "factory-metrics.json"), JSON.stringify(data));
}

describe("finding the tickets (Z23)", () => {
  it("reads the working tree and every branch, keeping the one updated last for each issue", () => {
    const root = throwaway("factory-dashboard-repo-");
    git(root, "init", "-q", "-b", "main");
    git(root, "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "--allow-empty", "-m", "base");
    // Paid invoices only on a branch, in two versions: an older one on main's history, a newer one.
    git(root, "switch", "-q", "-c", "paid-invoices");
    writeMetrics(root, { ...PAID, updated_at: "2026-12-14T09:00:00.000Z", outcome: "Working" });
    git(root, "add", "-A");
    git(root, "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "-m", "old");
    git(root, "branch", "paid-invoices-old");
    writeMetrics(root, { ...PAID, updated_at: "2026-12-14T11:00:00.000Z" });
    git(root, "add", "-A");
    git(root, "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "-m", "new");
    git(root, "switch", "-q", "main");
    // Books only in the working tree, never committed.
    writeMetrics(root, BOOKS);

    const tickets = findTickets(root);
    expect(tickets.map((ticket) => ticket.issue)).toEqual([4, 1]);
    expect(tickets[0].outcome).toBe("Ready for review");
    expect(tickets[0].updated_at).toBe("2026-12-14T11:00:00.000Z");
  });

  it("writes the page to factory-dashboard/index.html and counts its tickets", () => {
    const root = throwaway("factory-dashboard-out-");
    git(root, "init", "-q", "-b", "main");
    writeMetrics(root, BOOKS);
    writeMetrics(root, { title: "Not metrics", branch: "broken" });
    const { file, count } = writeDashboard(root);
    expect(file).toBe(path.join(root, "factory-dashboard", "index.html"));
    expect(count).toBe(1);
    expect(readFileSync(file, "utf8")).toContain("<title>Factory runs</title>");
  });
});

describe("the page file (Z24)", () => {
  it("carries its data and script, and asks for no address outside itself", () => {
    const page = buildPage([BOOKS]);
    expect(page).toContain('id="factory-data"');
    expect(page).toContain("function renderDashboard");
    expect(page).not.toMatch(/<script[^>]+src=/);
    expect(page).not.toMatch(/<link[^>]+href=/);
    expect(page).not.toMatch(/@import|url\(/);
  });

  it("can't have its script ended by a title's text", () => {
    const page = buildPage([{ ...BOOKS, title: "</script><script>alert(1)</script>" }]);
    expect(page.match(/<\/script>/g)).toHaveLength(2);
    const data = page.match(/<script type="application\/json" id="factory-data">(.*?)<\/script>/s)[1];
    expect(JSON.parse(data).tickets[0].title).toBe("</script><script>alert(1)</script>");
  });
});

describe("shortened figures (Z29)", () => {
  it("shortens tokens, and keeps cents and minutes", () => {
    expect(formatTokens(950)).toBe("950");
    expect(formatTokens(9500)).toBe("9.5K");
    expect(formatTokens(340_200)).toBe("340K");
    expect(formatTokens(1_200_000)).toBe("1.2M");
    expect(formatTokens(39_768_922)).toBe("39.8M");
    expect(formatCost(8.589644)).toBe("$8.59");
    expect(formatDuration(245_000)).toBe("4m 05s");
    expect(formatDuration(5_520_000)).toBe("1h 32m");
  });
});

function render(tickets) {
  const root = document.createElement("main");
  document.body.replaceChildren(root);
  const data = JSON.parse(
    buildPage(tickets).match(/<script type="application\/json" id="factory-data">(.*?)<\/script>/s)[1],
  );
  renderDashboard(root, data);
  return root;
}

function texts(nodes) {
  return [...nodes].map((node) => node.textContent.trim());
}

function columnText(root, label) {
  const headings = texts(root.querySelectorAll("table.tickets thead th"));
  const index = headings.findIndex((text) => text.replace(/[↑↓]/, "").trim() === label);
  return texts(root.querySelectorAll(`table.tickets tbody tr td:nth-child(${index + 1})`));
}

describe("the dashboard (Z25 to Z30)", () => {
  let root;
  beforeEach(() => {
    root = render([BOOKS, PAID]);
  });

  it("leads with the four figures for every ticket", () => {
    const all = summarize(BOOKS).tokens + summarize(PAID).tokens;
    const figures = [...root.querySelectorAll(".figure")].map((figure) => [
      figure.querySelector(".label").textContent,
      figure.querySelector(".value").textContent,
    ]);
    expect(figures).toEqual([
      ["Tickets", "2"],
      ["Tokens", formatTokens(all)],
      ["API-equivalent cost", formatCost(summarize(BOOKS).cost_usd + summarize(PAID).cost_usd)],
      // Paid invoices went back twice, from Test and from Review, and Books never did.
      ["Cycles", "2"],
    ]);
  });

  it("has a bar for each ticket in Tokens by ticket", () => {
    const chart = root.querySelector(".chart");
    expect(chart.querySelector("h2").textContent).toBe("Tokens by ticket");
    expect(texts(chart.querySelectorAll(".bar-name"))).toEqual(["#4 Paid invoices", "#1 Books"]);
    expect(texts(chart.querySelectorAll(".bar-value"))).toEqual([
      formatTokens(summarize(PAID).tokens),
      formatTokens(summarize(BOOKS).tokens),
    ]);
  });

  it("shows a bar's exact figures when it takes focus", () => {
    const bar = root.querySelector(".chart .bar-row");
    bar.dispatchEvent(new Event("focus"));
    const tooltip = root.querySelector(".chart .tooltip");
    expect(tooltip.hidden).toBe(false);
    expect(tooltip.textContent).toContain(`${new Intl.NumberFormat("en-US").format(summarize(PAID).tokens)} tokens`);
  });

  it("has the spec's columns in order, the newest issue first", () => {
    expect(texts(root.querySelectorAll("table.tickets thead th")).map((text) => text.replace(/ ?[↑↓]$/, ""))).toEqual([
      "Ticket",
      "Outcome",
      "Plan",
      "Design",
      "Build: plan.md",
      "Build",
      "Test",
      "Review",
      "Review fixes",
      "Tokens",
      "Cost",
      "Time",
      "Hops",
      "Cycles",
    ]);
    expect(columnText(root, "Ticket")).toEqual(["#4 Paid invoices", "#1 Books"]);
    // Build adds up the first build and the return to it.
    const build = summarize(PAID).byStage.build.tokens;
    expect(columnText(root, "Build")[0]).toBe(formatTokens(build));
    expect(columnText(root, "Hops")).toEqual(["7", "2"]);
    expect(columnText(root, "Cycles")).toEqual(["2", "0"]);
  });

  it("sorts by a column, and reverses it when the column is chosen again", () => {
    const cycles = () => root.querySelector('th[data-key="cycles"]');
    cycles().querySelector("button").click();
    expect(cycles().getAttribute("aria-sort")).toBe("descending");
    expect(columnText(root, "Cycles")).toEqual(["2", "0"]);
    expect(document.activeElement).toBe(cycles().querySelector("button"));
    cycles().querySelector("button").click();
    expect(cycles().getAttribute("aria-sort")).toBe("ascending");
    expect(columnText(root, "Cycles")).toEqual(["0", "2"]);
    expect(root.querySelector('th[data-key="ticket"]').getAttribute("aria-sort")).toBe("none");
  });

  it("opens a ticket by click, with its bar marked, its stages, its path and its steps", () => {
    root.querySelector('tr[data-issue="4"]').click();
    expect(root.querySelector('tr[data-issue="4"]').getAttribute("aria-current")).toBe("true");
    expect(root.querySelector(".chart .bar-row.open .bar-name").textContent).toBe("#4 Paid invoices");

    const detail = root.querySelector(".detail");
    expect(detail.querySelector("h2").textContent).toBe("#4 Paid invoices");
    expect(detail.querySelector("a").getAttribute("href")).toBe("https://github.com/o/r/actions/runs/4");

    const stages = detail.querySelectorAll(".chart")[0];
    expect(stages.querySelector("h2").textContent).toBe("Tokens by stage");
    expect(texts(stages.querySelectorAll(".bar-name"))).toEqual(
      STAGES.filter((stage) => stage.id !== "pull-request").map((stage) => stage.name),
    );

    expect(texts(detail.querySelectorAll(".path li"))).toEqual([
      "Build",
      "→Test, failed",
      "→Back to BuildBuild",
      "→Test, passed",
      "→Pull request",
      "→Review",
      "→Back for review fixesReview fixes",
      "→Test, passed",
    ]);

    const steps = detail.querySelector("table.steps");
    expect(texts(steps.querySelectorAll("thead th"))).toEqual([
      "Step",
      "Stage",
      "Verdict",
      "Input",
      "Output",
      "Cache read",
      "Cache write",
      "Tokens",
      "Cost",
      "Turns",
      "Time",
    ]);
    const second = texts(steps.querySelectorAll("tbody tr:nth-child(2) td"));
    expect(second.slice(0, 3)).toEqual(["2", "Test", "Failed"]);
    expect(second.at(-1)).toBe("1m 05s");
  });

  it("opens a ticket by Enter and by Space", () => {
    const books = root.querySelector('tr[data-issue="1"]');
    books.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    expect(root.querySelector(".detail h2").textContent).toBe("#1 Books");
    expect(document.activeElement).toBe(root.querySelector('tr[data-issue="1"]'));
    root.querySelector('tr[data-issue="4"]').dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true }));
    expect(root.querySelector(".detail h2").textContent).toBe("#4 Paid invoices");
  });

  it("says so when there are no tickets, with no chart or table", () => {
    const empty = render([]);
    expect(empty.querySelector("h1").textContent).toBe("Factory runs");
    expect(empty.textContent).toContain(
      "No factory runs yet. Label an issue factory on GitHub, then run git fetch and npm run factory:dashboard again.",
    );
    expect(empty.querySelector(".chart")).toBeNull();
    expect(empty.querySelector("table")).toBeNull();
  });
});
