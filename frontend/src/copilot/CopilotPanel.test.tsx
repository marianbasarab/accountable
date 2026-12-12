import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { holdSaves, mockApi, renderApp, user, type Call } from "../test-utils";
import { CopilotPanel, EXAMPLES, FIRST_OPEN, NOT_SET_UP } from "./CopilotPanel";

const READY = { ready: true, model: "openrouter/free", copy: "local" };
const ANSWER = { answer: "Profit this month is $4,250.00.", looked_at: ["profit for October 2026", "deals"] };

type Reply = { status?: number; body: unknown };

/** The panel on its own, with the backend answering each question with the next reply given. */
function showPanel(replies: Reply[] = [{ body: ANSWER }], status: unknown = READY) {
  const queue = [...replies];
  const calls = mockApi({
    "GET /copilot": status,
    "POST /copilot/chat": () => queue.shift() ?? { body: ANSWER },
  });
  const onClose = vi.fn();
  renderApp(<CopilotPanel open onClose={onClose} />);
  return { calls, onClose };
}

function box() {
  return screen.getByRole("textbox", { name: "Ask a question" });
}

function sent(calls: Call[]) {
  return calls.filter(({ method }) => method === "POST").map(({ body }) => body);
}

function conversation() {
  return within(screen.getByRole("log", { name: "Conversation" }));
}

describe("before the first question (J5)", () => {
  it("says what it can do, with the model it uses and three examples", async () => {
    showPanel();
    expect(await screen.findByText("openrouter/free")).toBeTruthy();
    expect(screen.getByText(FIRST_OPEN)).toBeTruthy();
    for (const example of EXAMPLES) expect(screen.getByRole("button", { name: example })).toBeTruthy();
  });

  it("sends an example's question when it's pressed", async () => {
    const { calls } = showPanel();
    await user().click(await screen.findByRole("button", { name: "What's our profit this month?" }));
    await screen.findByText(ANSWER.answer);
    expect(sent(calls)).toEqual([{ messages: [{ role: "user", content: "What's our profit this month?" }] }]);
    expect(screen.queryByText(FIRST_OPEN)).toBeNull();
  });
});

describe("asking (J3)", () => {
  it("sends with Enter, and Shift+Enter starts a new line", async () => {
    const { calls } = showPanel();
    await user().type(box(), "Which deals{Shift>}{Enter}{/Shift}close this month?{Enter}");
    await screen.findByText(ANSWER.answer);
    expect(sent(calls)).toEqual([{ messages: [{ role: "user", content: "Which deals\nclose this month?" }] }]);
    expect((box() as HTMLTextAreaElement).value).toBe("");
  });

  it("sends with Send, and the spaces at the ends are left off", async () => {
    const { calls } = showPanel();
    await user().type(box(), "  Profit?  ");
    await user().click(screen.getByRole("button", { name: "Send" }));
    await screen.findByText(ANSWER.answer);
    expect(sent(calls)).toEqual([{ messages: [{ role: "user", content: "Profit?" }] }]);
  });

  it("doesn't send a blank question", async () => {
    const { calls } = showPanel();
    await user().type(box(), "   {Enter}");
    await user().click(screen.getByRole("button", { name: "Send" }));
    expect(sent(calls)).toEqual([]);
  });

  it("counts 2,000 characters as the backend does, so 2,000 emoji go and one more doesn't", async () => {
    const { calls } = showPanel();
    const field = box() as HTMLTextAreaElement;
    // Each emoji is one character, and two UTF-16 code units, as a JavaScript string's length counts them.
    await user().click(field);
    await user().paste("😀".repeat(2_001));
    await user().keyboard("{Enter}");
    expect(await screen.findByRole("alert")).toHaveProperty(
      "textContent",
      "Keep the question to 2,000 characters or fewer.",
    );
    expect(sent(calls)).toEqual([]);

    await user().clear(field);
    await user().paste("😀".repeat(2_000));
    await user().keyboard("{Enter}");
    await screen.findByText(ANSWER.answer);
    expect(sent(calls)).toHaveLength(1);
  });

  it("sends nothing more while an answer is on its way, though the box can still be typed in", async () => {
    const { calls } = showPanel();
    const release = holdSaves();
    await user().type(box(), "Profit?{Enter}");
    expect(await screen.findByText("Looking things up")).toBeTruthy();

    await user().type(box(), "And bills?{Enter}");
    expect((box() as HTMLTextAreaElement).value).toBe("And bills?");

    release();
    await screen.findByText(ANSWER.answer);
    expect(sent(calls)).toHaveLength(1);
    expect(screen.queryByText("Looking things up")).toBeNull();
  });

  it("sends the whole conversation so far with the next question", async () => {
    const { calls } = showPanel([{ body: ANSWER }, { body: { answer: "Two bills.", looked_at: [] } }]);
    await user().type(box(), "Profit?{Enter}");
    await screen.findByText(ANSWER.answer);
    await user().type(box(), "And bills?{Enter}");
    await screen.findByText("Two bills.");
    expect(sent(calls)[1]).toEqual({
      messages: [
        { role: "user", content: "Profit?" },
        { role: "assistant", content: ANSWER.answer },
        { role: "user", content: "And bills?" },
      ],
    });
  });
});

describe("a long conversation (J17)", () => {
  it("sends only the last 20 messages, ending with the question, and still shows all of it", async () => {
    const answers = Array.from({ length: 11 }, (_, index) => ({ body: { answer: `Answer ${index}`, looked_at: [] } }));
    const { calls } = showPanel(answers);
    for (let index = 0; index < 11; index += 1) {
      await user().type(box(), `Question ${index}{Enter}`);
      await screen.findByText(`Answer ${index}`);
    }
    const last = sent(calls).at(-1) as { messages: { role: string; content: string }[] };
    expect(last.messages).toHaveLength(20);
    expect(last.messages[0]).toEqual({ role: "assistant", content: "Answer 0" });
    expect(last.messages.at(-1)).toEqual({ role: "user", content: "Question 10" });
    expect(conversation().getByText("Question 0")).toBeTruthy();
    expect(conversation().getByText("Answer 10")).toBeTruthy();
  });

  it("sends an earlier answer over 20,000 characters cut to that length, counted as the backend counts", async () => {
    const long = "😀".repeat(20_005);
    const { calls } = showPanel([{ body: { answer: long, looked_at: [] } }, { body: ANSWER }]);
    await user().type(box(), "Tell me everything{Enter}");
    await waitFor(() => expect(sent(calls)).toHaveLength(1));
    await user().type(box(), "And now?{Enter}");
    await screen.findByText(ANSWER.answer);
    const [, earlier] = (sent(calls)[1] as { messages: { content: string }[] }).messages;
    expect([...earlier.content]).toHaveLength(20_000);
    expect(conversation().getByText(long)).toBeTruthy();
  });
});

describe("answers (J9, J11)", () => {
  it("shows the answer with its line breaks and what it looked at", async () => {
    showPanel([{ body: { answer: "Profit is $4,250.00.\nInvoiced $5,000.00.", looked_at: ANSWER.looked_at } }]);
    await user().type(box(), "Profit?{Enter}");
    const answer = await conversation().findByText(/Profit is \$4,250\.00\./);
    expect(answer.textContent).toBe("Profit is $4,250.00.\nInvoiced $5,000.00.");
    expect(answer.className).toContain("whitespace-pre-wrap");
    expect(conversation().getByText("Looked at: profit for October 2026, deals")).toBeTruthy();
  });

  it("shows no Looked at line when it looked at nothing", async () => {
    showPanel([{ body: { answer: "I can only look things up.", looked_at: [] } }]);
    await user().type(box(), "Move a deal{Enter}");
    await screen.findByText("I can only look things up.");
    expect(screen.queryByText(/Looked at/)).toBeNull();
  });

  it("shows markup, a picture and a link in an answer exactly as typed, making nothing of them", async () => {
    const typed = 'A <b>bold</b> claim <img src=x onerror="alert(1)"> and [a link](https://evil.example)';
    showPanel([{ body: { answer: typed, looked_at: [] } }]);
    await user().type(box(), "Hi{Enter}");
    const answer = await conversation().findByText(typed);
    expect(answer.textContent).toBe(typed);
    const log = screen.getByRole("log", { name: "Conversation" });
    expect(log.querySelector("b, img, a")).toBeNull();
  });
});

describe("when it can't answer (J18 to J21)", () => {
  it.each(["local", "shared"] as const)("says it isn't set up in the %s copy, in place of the box", async (copy) => {
    showPanel([], { ready: false, model: "openrouter/free", copy });
    expect(await screen.findByText(NOT_SET_UP[copy])).toBeTruthy();
    expect(screen.queryByRole("textbox", { name: "Ask a question" })).toBeNull();
    expect(screen.queryByText(FIRST_OPEN)).toBeNull();
  });

  it("moves focus from the box to Close when the reply says it isn't set up, so Escape still closes it", async () => {
    const { onClose } = showPanel([], { ready: false, model: "openrouter/free", copy: "local" });
    expect(document.activeElement).toBe(box());
    await screen.findByText(NOT_SET_UP.local);

    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Close" }));
    await user().keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledOnce();
  });

  it.each([
    [502, "The model's limit is used up for now. Try again in a minute. Free models allow 50 requests a day."],
    [502, "That took too many steps. Try a narrower question."],
    [503, "The Copilot isn't set up yet. Ask whoever runs Accountable to add an OpenRouter key."],
  ])("shows the backend's words for a %i, and Try again sends the same question once", async (status, words) => {
    const { calls } = showPanel([{ status, body: { detail: words, reason: "x" } }, { body: ANSWER }]);
    await user().type(box(), "Profit?{Enter}");
    expect(await screen.findByText(words)).toBeTruthy();
    expect(conversation().getByText("Profit?")).toBeTruthy();

    await user().click(screen.getByRole("button", { name: "Try again" }));

    await screen.findByText(ANSWER.answer);
    expect(screen.queryByText(words)).toBeNull();
    expect(sent(calls)).toEqual([
      { messages: [{ role: "user", content: "Profit?" }] },
      { messages: [{ role: "user", content: "Profit?" }] },
    ]);
  });

  it("says the backend can't be reached, and puts the question back in the box", async () => {
    showPanel();
    vi.stubGlobal("fetch", () => Promise.reject(new TypeError("Failed to fetch")));
    await user().type(box(), "Profit?{Enter}");
    expect(await screen.findByRole("alert")).toHaveProperty(
      "textContent",
      "Can't reach Accountable. Check that it's still running.",
    );
    await waitFor(() => expect((box() as HTMLTextAreaElement).value).toBe("Profit?"));
    expect(conversation().queryByText("Profit?")).toBeNull();
  });
});

describe("New chat and the page beside it (J2, J4)", () => {
  it("New chat clears the conversation and starts again", async () => {
    showPanel();
    await user().type(box(), "Profit?{Enter}");
    await screen.findByText(ANSWER.answer);

    await user().click(screen.getByRole("button", { name: "New chat" }));

    expect(screen.queryByText(ANSWER.answer)).toBeNull();
    expect(screen.getByText(FIRST_OPEN)).toBeTruthy();
  });

  it("isn't a dialog, so the page beside it can still be used", async () => {
    showPanel();
    await screen.findByText("openrouter/free");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.body.getAttribute("style") ?? "").not.toContain("pointer-events");
    expect(screen.getByRole("complementary", { name: "Copilot" }).getAttribute("aria-modal")).toBeNull();
  });

  it("Close asks to close it", async () => {
    const { onClose } = showPanel();
    await user().click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalledOnce();
  });
});
