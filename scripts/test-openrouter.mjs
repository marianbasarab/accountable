// The end-to-end tests' stand-in for OpenRouter, so no test reaches a real model or needs a key.
// Node built-ins only. test-servers.mjs starts one for each Playwright worker and points that
// worker's backend at it, and each test tells it what to answer:
//
//   POST /__script      {steps: [...]}, replacing any left from the last test. A step is
//                       {tool_calls: [{name, arguments}]}, {content: "..."} or {status: 429}.
//                       {{tool:<name>:<field>}} in content is filled with that field of the tool's
//                       reply in the request, so a test can check a figure came from the API.
//   GET  /__received    every request since the last script, to check what the model was told.
//   POST /v1/chat/completions   takes the next step. With none left it answers "No script.".

import http from "node:http";

const FILLED = /\{\{tool:([a-z_]+):([a-z_]+)\}\}/g;

/** The tools' replies in a request, by tool name, from the calls the model made earlier in it. */
function toolReplies(messages) {
  const names = new Map();
  for (const message of messages) {
    for (const call of message.tool_calls ?? []) names.set(call.id, call.function.name);
  }
  const replies = {};
  for (const message of messages) {
    if (message.role !== "tool") continue;
    const reply = JSON.parse(message.content);
    replies[names.get(message.tool_call_id)] = reply.data_from_records ?? reply;
  }
  return replies;
}

/** The words of a step, with each {{tool:...}} filled from the request. */
export function fill(content, messages) {
  const replies = toolReplies(messages);
  return content.replace(FILLED, (_whole, tool, field) => String(replies[tool]?.[field] ?? `(no ${tool} ${field})`));
}

/** The reply for one step, in OpenAI's chat completions format. */
export function answerFor(step, messages) {
  if (step.status) return { status: step.status, body: { error: { code: step.status, message: "Stand-in refusal" } } };
  const toolCalls = (step.tool_calls ?? []).map(({ name, arguments: args }, index) => ({
    id: `call-${index}`,
    type: "function",
    function: { name, arguments: JSON.stringify(args ?? {}) },
  }));
  const message = { role: "assistant", content: step.content === undefined ? null : fill(step.content, messages) };
  if (toolCalls.length > 0) message.tool_calls = toolCalls;
  return { status: 200, body: { choices: [{ message }] } };
}

function readBody(request) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    request.on("data", (chunk) => chunks.push(chunk));
    request.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    request.on("error", reject);
  });
}

function reply(response, status, body) {
  response.writeHead(status, { "content-type": "application/json" });
  response.end(JSON.stringify(body));
}

/** Listens on a port the system picks, on this computer only, and resolves with its address. */
export function startStandIn() {
  let steps = [];
  let received = [];
  const server = http.createServer(async (request, response) => {
    const text = await readBody(request);
    if (request.method === "POST" && request.url === "/__script") {
      steps = JSON.parse(text).steps;
      received = [];
      return reply(response, 200, { ok: true });
    }
    if (request.method === "GET" && request.url === "/__received") return reply(response, 200, received);
    if (request.method === "POST" && request.url === "/v1/chat/completions") {
      const body = JSON.parse(text);
      received.push(body);
      const { status, body: answer } = answerFor(steps.shift() ?? { content: "No script." }, body.messages);
      return reply(response, status, answer);
    }
    return reply(response, 404, { error: { code: 404, message: "Not a stand-in route" } });
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve({ server, address: `http://127.0.0.1:${server.address().port}` }));
  });
}
