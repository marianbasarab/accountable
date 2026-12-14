// The factory dashboard's own script (docs/specs/factory.md, Z25 to Z30). npm run factory:dashboard
// puts it inside the page with the data, so the page needs nothing else. It builds the page with the
// DOM alone, and text from the data only ever goes in as text.

const NUMBER = new Intl.NumberFormat("en-US");
const DOLLARS = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

export function formatTokens(count) {
  if (count < 1000) return String(count);
  if (count < 10_000) return `${trimZero((count / 1000).toFixed(1))}K`;
  if (count < 1_000_000) return `${Math.round(count / 1000)}K`;
  return `${trimZero((count / 1_000_000).toFixed(1))}M`;
}

function trimZero(text) {
  return text.endsWith(".0") ? text.slice(0, -2) : text;
}

export function formatCost(dollars) {
  return DOLLARS.format(dollars);
}

export function formatDuration(ms) {
  const seconds = Math.round(ms / 1000);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (hours > 0) return `${hours}h ${String(minutes).padStart(2, "0")}m`;
  return `${minutes}m ${String(seconds % 60).padStart(2, "0")}s`;
}

function plural(count, word) {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

function exactTokens(count) {
  return `${NUMBER.format(count)} tokens`;
}

function el(tag, attributes = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (value === undefined || value === false) continue;
    if (name === "class") node.className = value;
    else if (name.startsWith("on")) node.addEventListener(name.slice(2), value);
    else node.setAttribute(name, value === true ? "" : value);
  }
  for (const child of children.flat()) {
    if (child === null || child === undefined || child === false) continue;
    node.append(child instanceof Node ? child : String(child));
  }
  return node;
}

function tokensText(count) {
  return el("span", { title: exactTokens(count) }, formatTokens(count));
}

function columns(stages) {
  const byStage = stages
    .filter((stage) => stage.id !== "pull-request")
    .map((stage) => ({
      key: stage.id,
      label: stage.name,
      numeric: true,
      value: (ticket) => ticket.summary.byStage[stage.id]?.tokens ?? 0,
      cell: (ticket) => tokensText(ticket.summary.byStage[stage.id]?.tokens ?? 0),
    }));
  return [
    {
      key: "ticket",
      label: "Ticket",
      numeric: true,
      value: (ticket) => ticket.issue ?? 0,
      cell: (ticket) => `#${ticket.issue} ${ticket.title}`,
    },
    { key: "outcome", label: "Outcome", value: (ticket) => ticket.outcome, cell: (ticket) => ticket.outcome },
    ...byStage,
    {
      key: "tokens",
      label: "Tokens",
      numeric: true,
      value: (ticket) => ticket.summary.tokens,
      cell: (ticket) => tokensText(ticket.summary.tokens),
    },
    {
      key: "cost",
      label: "Cost",
      numeric: true,
      value: (ticket) => ticket.summary.cost_usd,
      cell: (ticket) => formatCost(ticket.summary.cost_usd),
    },
    {
      key: "time",
      label: "Time",
      numeric: true,
      value: (ticket) => ticket.summary.duration_ms,
      cell: (ticket) => formatDuration(ticket.summary.duration_ms),
    },
    { key: "hops", label: "Hops", numeric: true, value: (ticket) => ticket.summary.hops, cell: (t) => t.summary.hops },
    {
      key: "cycles",
      label: "Cycles",
      numeric: true,
      value: (ticket) => ticket.summary.cycles,
      cell: (ticket) => ticket.summary.cycles,
    },
  ];
}

// Figures sort largest first and words A to Z, and choosing the same heading again reverses it.
function sorted(tickets, column, descending) {
  const order = column.numeric
    ? (a, b) => column.value(a) - column.value(b)
    : (a, b) => String(column.value(a)).localeCompare(String(column.value(b)));
  const list = [...tickets].sort(order);
  return descending ? list.reverse() : list;
}

function figures(tickets) {
  const sum = (pick) => tickets.reduce((total, ticket) => total + pick(ticket.summary), 0);
  const tokens = sum((summary) => summary.tokens);
  const figure = (label, value, title) =>
    el("div", { class: "figure" }, el("p", { class: "label" }, label), el("p", { class: "value", title }, value));
  return el(
    "section",
    { class: "figures", "aria-label": "Every ticket" },
    figure("Tickets", NUMBER.format(tickets.length)),
    figure("Tokens", formatTokens(tokens), exactTokens(tokens)),
    figure("API-equivalent cost", formatCost(sum((summary) => summary.cost_usd))),
    figure("Cycles", NUMBER.format(sum((summary) => summary.cycles))),
  );
}

// A one-series horizontal bar chart: each bar named on its left and labeled at its end, with the
// exact figures in a tooltip on hover or focus.
function barChart({ title, bars, tooltip }) {
  const largest = Math.max(1, ...bars.map((bar) => bar.value));
  const tip = el("div", { class: "tooltip", role: "status", hidden: true });
  const show = (bar, row) => {
    tip.textContent = tooltip(bar);
    tip.hidden = false;
    tip.style.top = `${row.offsetTop - 8}px`;
  };
  const hide = () => {
    tip.hidden = true;
  };
  const rows = bars.map((bar) => {
    const row = el(
      "div",
      {
        class: `bar-row${bar.open ? " open" : ""}`,
        tabindex: "0",
        "aria-label": tooltip(bar),
        "data-name": bar.name,
      },
      el("span", { class: "bar-name" }, bar.name),
      el(
        "span",
        { class: "bar-track" },
        el("span", { class: "bar", style: `width: ${(bar.value / largest) * 100}%` }),
        el("span", { class: "bar-value" }, bar.label),
      ),
    );
    row.addEventListener("mouseenter", () => show(bar, row));
    row.addEventListener("focus", () => show(bar, row));
    row.addEventListener("mouseleave", hide);
    row.addEventListener("blur", hide);
    return row;
  });
  return el("section", { class: "panel chart" }, el("h2", {}, title), el("div", { class: "bars" }, rows, tip));
}

function ticketChart(tickets, openIssue) {
  return barChart({
    title: "Tokens by ticket",
    bars: tickets.map((ticket) => ({
      name: `#${ticket.issue} ${ticket.title}`,
      value: ticket.summary.tokens,
      label: formatTokens(ticket.summary.tokens),
      open: ticket.issue === openIssue,
      cost: ticket.summary.cost_usd,
    })),
    tooltip: (bar) => `${bar.name}: ${exactTokens(bar.value)}, ${formatCost(bar.cost)}`,
  });
}

function stageChart(ticket, stages) {
  const total = Math.max(1, ticket.summary.tokens);
  return barChart({
    title: "Tokens by stage",
    bars: stages
      .filter((stage) => stage.id !== "pull-request")
      .map((stage) => {
        const { tokens, cost_usd: cost } = ticket.summary.byStage[stage.id] ?? { tokens: 0, cost_usd: 0 };
        return {
          name: stage.name,
          value: tokens,
          label: `${formatTokens(tokens)}, ${Math.round((tokens / total) * 100)}%`,
          cost,
        };
      }),
    tooltip: (bar) => `${bar.name}: ${exactTokens(bar.value)}, ${formatCost(bar.cost)}`,
  });
}

function stageName(stages, id) {
  return stages.find((stage) => stage.id === id)?.name ?? id;
}

function placeOf(stages, id) {
  return stages.find((stage) => stage.id === id)?.place ?? 0;
}

function path(ticket, stages) {
  const items = ticket.steps.map((step, i) => {
    const previous = ticket.steps[i - 1];
    const back = previous && placeOf(stages, step.stage) < placeOf(stages, previous.stage);
    const verdict = step.verdict ? `, ${step.verdict}` : "";
    return el(
      "li",
      { class: back ? "back" : undefined },
      i > 0 ? el("span", { class: "arrow", "aria-hidden": "true" }, "→") : null,
      back
        ? el("span", { class: "back-label" }, step.stage === "review-fix" ? "Back for review fixes" : "Back to Build")
        : null,
      el(
        "span",
        { class: `step${step.verdict === "failed" ? " failed" : ""}` },
        stageName(stages, step.stage),
        verdict,
      ),
    );
  });
  return el("section", { class: "panel" }, el("h2", {}, "Path"), el("ol", { class: "path" }, items));
}

function stepsTable(ticket, stages) {
  const words = ["Stage", "Verdict"];
  const headings = [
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
  ];
  const rows = ticket.steps.map((step, i) => {
    const tokens = step.tokens ?? { input: 0, output: 0, cache_read: 0, cache_write: 0 };
    const total = tokens.input + tokens.output + tokens.cache_read + tokens.cache_write;
    return el(
      "tr",
      {},
      el("td", { class: "num" }, i + 1),
      el("td", {}, stageName(stages, step.stage)),
      el("td", {}, step.verdict ? step.verdict[0].toUpperCase() + step.verdict.slice(1) : ""),
      [tokens.input, tokens.output, tokens.cache_read, tokens.cache_write, total].map((count) =>
        el("td", { class: "num" }, tokensText(count)),
      ),
      el("td", { class: "num" }, formatCost(step.cost_usd ?? 0)),
      el("td", { class: "num" }, step.turns ?? 0),
      el("td", { class: "num" }, formatDuration(step.duration_ms ?? 0)),
    );
  });
  return el(
    "section",
    { class: "panel" },
    el("h2", {}, "Steps"),
    el(
      "div",
      { class: "scroll" },
      el(
        "table",
        { class: "steps" },
        el(
          "thead",
          {},
          el(
            "tr",
            {},
            headings.map((heading) =>
              el("th", { scope: "col", class: words.includes(heading) ? undefined : "num" }, heading),
            ),
          ),
        ),
        el("tbody", {}, rows),
      ),
    ),
  );
}

function detail(ticket, stages) {
  // Only a GitHub address becomes a link, since metrics come from any branch git has fetched.
  const lastRun = (ticket.runs ?? []).filter((run) => String(run).startsWith("https://")).at(-1);
  return el(
    "section",
    { class: "detail", "aria-label": `Ticket #${ticket.issue}` },
    el(
      "div",
      { class: "detail-head" },
      el("h2", {}, `#${ticket.issue} ${ticket.title}`),
      el(
        "p",
        { class: "muted" },
        `${ticket.outcome}. ${plural(ticket.summary.hops, "hop")}, ${plural(ticket.summary.cycles, "cycle")}. `,
        lastRun ? el("a", { href: lastRun }, "Runs on GitHub") : null,
      ),
    ),
    stageChart(ticket, stages),
    path(ticket, stages),
    stepsTable(ticket, stages),
  );
}

function ticketsTable(state, rerender) {
  const cols = columns(state.stages);
  const column = cols.find((col) => col.key === state.sortKey);
  const list = sorted(state.tickets, column, state.descending);
  const heading = (col) => {
    const sort = col.key === state.sortKey ? (state.descending ? "descending" : "ascending") : "none";
    const choose = () => {
      state.descending = col.key === state.sortKey ? !state.descending : Boolean(col.numeric);
      state.sortKey = col.key;
      rerender(`th[data-key="${col.key}"] button`);
    };
    return el(
      "th",
      {
        scope: "col",
        "aria-sort": sort,
        "data-key": col.key,
        class: col.numeric && col.key !== "ticket" ? "num" : undefined,
      },
      el("button", { type: "button", onclick: choose }, col.label),
    );
  };
  const row = (ticket) => {
    const open = () => {
      state.openIssue = ticket.issue;
      rerender(`tr[data-issue="${ticket.issue}"]`);
    };
    return el(
      "tr",
      {
        tabindex: "0",
        "data-issue": String(ticket.issue),
        "aria-current": ticket.issue === state.openIssue ? "true" : undefined,
        onclick: open,
        onkeydown: (event) => {
          if (event.key !== "Enter" && event.key !== " ") return;
          event.preventDefault();
          open();
        },
      },
      cols.map((col) => el("td", { class: col.numeric && col.key !== "ticket" ? "num" : undefined }, col.cell(ticket))),
    );
  };
  return {
    list,
    node: el(
      "section",
      { class: "panel" },
      el("h2", {}, "Tickets"),
      el(
        "div",
        { class: "scroll" },
        el(
          "table",
          { class: "tickets" },
          el("thead", {}, el("tr", {}, cols.map(heading))),
          el("tbody", {}, list.map(row)),
        ),
      ),
    ),
  };
}

export function renderDashboard(root, { tickets, stages }) {
  const state = { tickets, stages, sortKey: "ticket", descending: true, openIssue: null };
  const render = (focusSelector) => {
    const header = el(
      "header",
      {},
      el("h1", {}, "Factory runs"),
      el("p", { class: "muted" }, "Tokens each ticket used in the software factory, and how often its work went back."),
    );
    if (tickets.length === 0) {
      root.replaceChildren(
        header,
        el(
          "p",
          { class: "panel empty" },
          "No factory runs yet. Label an issue factory on GitHub, then run git fetch and npm run factory:dashboard again.",
        ),
      );
      return;
    }
    const table = ticketsTable(state, render);
    const open = tickets.find((ticket) => ticket.issue === state.openIssue);
    const parts = [header, figures(tickets), ticketChart(table.list, state.openIssue), table.node];
    if (open) parts.push(detail(open, stages));
    root.replaceChildren(...parts);
    if (focusSelector) root.querySelector(focusSelector)?.focus();
  };
  render();
}
