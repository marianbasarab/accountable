// npm run factory:dashboard (docs/specs/factory.md, Z23, Z24): finds every factory-metrics.json in
// the working tree and on every branch git knows, keeps the one updated last for each issue, and
// writes factory-dashboard/index.html, one self-contained page, then opens it. It only reads git,
// so a ticket still on GitHub shows after git fetch. --no-open leaves the browser alone.

import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import console from "node:console";
import process from "node:process";
import { STAGES, summarize } from "../.github/factory/flow.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const METRICS_FILE = /^docs\/changes\/[^/]+\/factory-metrics\.json$/;

function git(root, args) {
  return execFileSync("git", args, {
    cwd: root,
    encoding: "utf8",
    maxBuffer: 1 << 28,
    stdio: ["ignore", "pipe", "ignore"],
  });
}

function parseMetrics(text) {
  try {
    const metrics = JSON.parse(text);
    return Array.isArray(metrics?.steps) ? metrics : null;
  } catch {
    return null;
  }
}

function fromWorkingTree(root) {
  const changes = join(root, "docs", "changes");
  if (!existsSync(changes)) return [];
  return readdirSync(changes)
    .map((folder) => join(changes, folder, "factory-metrics.json"))
    .filter((file) => existsSync(file))
    .map((file) => parseMetrics(readFileSync(file, "utf8")));
}

function branches(root) {
  try {
    return git(root, ["for-each-ref", "--format=%(refname)", "refs/heads", "refs/remotes"])
      .split("\n")
      .filter((ref) => ref && !ref.endsWith("/HEAD"));
  } catch {
    return [];
  }
}

function fromBranch(root, ref) {
  const files = git(root, ["ls-tree", "-r", "--name-only", ref, "--", "docs/changes"])
    .split("\n")
    .filter((file) => METRICS_FILE.test(file));
  return files.map((file) => parseMetrics(git(root, ["show", `${ref}:${file}`])));
}

// One for each issue, the one updated last. The working tree comes first, so it wins a tie.
function newestForEachIssue(found) {
  const kept = new Map();
  for (const metrics of found) {
    if (!metrics) continue;
    const key = metrics.issue ?? metrics.branch;
    const current = kept.get(key);
    if (!current || (metrics.updated_at ?? "") > (current.updated_at ?? "")) kept.set(key, metrics);
  }
  return [...kept.values()];
}

export function findTickets(root) {
  const found = fromWorkingTree(root);
  for (const ref of branches(root)) found.push(...fromBranch(root, ref));
  return newestForEachIssue(found).sort((a, b) => (b.issue ?? 0) - (a.issue ?? 0));
}

// The data goes in as JSON with every "<" escaped, so no text in it can end its script tag.
function pageData(tickets) {
  const data = {
    stages: STAGES,
    tickets: tickets.map((metrics) => ({
      issue: metrics.issue,
      title: metrics.title ?? metrics.branch,
      branch: metrics.branch,
      outcome: metrics.outcome,
      runs: metrics.runs ?? [],
      updated_at: metrics.updated_at,
      steps: metrics.steps,
      summary: summarize(metrics),
    })),
  };
  return JSON.stringify(data).replaceAll("<", "\\u003c");
}

export function buildPage(tickets) {
  const view = readFileSync(join(HERE, "factory-dashboard-view.mjs"), "utf8");
  const style = readFileSync(join(HERE, "factory-dashboard.css"), "utf8");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>Factory runs</title>
<style>
${style}
</style>
</head>
<body>
<main id="app"></main>
<script type="application/json" id="factory-data">${pageData(tickets)}</script>
<script type="module">
${view}
renderDashboard(document.getElementById("app"), JSON.parse(document.getElementById("factory-data").textContent));
</script>
</body>
</html>
`;
}

export function writeDashboard(root, outFolder = join(root, "factory-dashboard")) {
  const tickets = findTickets(root);
  mkdirSync(outFolder, { recursive: true });
  const file = join(outFolder, "index.html");
  writeFileSync(file, buildPage(tickets));
  return { file, count: tickets.length };
}

function openInBrowser(file) {
  const opener = { darwin: "open", win32: "explorer" }[process.platform] ?? "xdg-open";
  spawn(opener, [file], { detached: true, stdio: "ignore" }).unref();
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = join(HERE, "..");
  const { file, count } = writeDashboard(root);
  console.log(`The factory dashboard, with ${count} ticket${count === 1 ? "" : "s"}: ${file}`);
  if (!process.argv.includes("--no-open")) openInBrowser(file);
}
