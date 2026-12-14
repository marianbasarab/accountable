import { type FormEvent, type KeyboardEvent, type RefObject, useEffect, useRef, useState } from "react";

import { ApiError } from "../lib/api";
import {
  type CopilotStatus,
  type Message,
  QUESTION_LIMIT,
  questionLength,
  toSend,
  useAsk,
  useCopilotStatus,
} from "./queries";

export const EXAMPLES = [
  "What's our profit this month?",
  "Which deals close this month?",
  "Which invoices are overdue?",
];

export const FIRST_OPEN =
  "Ask about your deals, contacts, invoices, bills and cash. The Copilot only looks things up, so it won't change anything.";

export const NOT_SET_UP: Record<CopilotStatus["copy"], string> = {
  local: "The Copilot isn't set up yet. Add OPENROUTER_API_KEY to .env, then restart Accountable.",
  shared: "The Copilot isn't set up yet. Ask whoever runs Accountable to add an OpenRouter key.",
};

const TOO_LONG = `Keep the question to ${QUESTION_LIMIT.toLocaleString("en-US")} characters or fewer.`;
const BUTTON = "h-8 rounded-control bg-page px-3 text-[13px] leading-[18px] font-semibold hover:bg-line/50";

/** A question or an answer as the panel shows it, with what the answer looked at (X9). */
type Entry = Message & { lookedAt?: string[] };

/** An answer that didn't come, with the words to show and the conversation to send again (X19, X20). */
type Failure = { message: string; sent: Message[] };

type Props = {
  /** Whether the panel is showing. It stays mounted while closed, to keep the conversation. */
  open: boolean;
  onClose: () => void;
};

/**
 * The Copilot's panel (X1 to X22). It floats over the page beside the button without blocking it,
 * so it isn't a dialog. The conversation lives in its state, which goes when the session does (X4),
 * and every answer is shown as text, never as markup (X11).
 */
export function CopilotPanel({ open, onClose }: Props) {
  const status = useCopilotStatus(true);
  const ask = useAsk();
  const [entries, setEntries] = useState<Entry[]>([]);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [question, setQuestion] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const newest = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLElement>(null);
  const questionBox = useRef<HTMLTextAreaElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const notSetUp = status.data?.ready === false ? NOT_SET_UP[status.data.copy] : null;

  // Focus goes into the box when the panel opens, or to Close when the Copilot isn't set up and
  // there's no box. The reply that says so comes after the panel opens and takes the box away, so
  // focus moves to Close then too, and stays in the panel, where Escape closes it (X2, X18).
  useEffect(() => {
    if (open) (questionBox.current ?? closeButton.current)?.focus();
  }, [open, notSetUp]);

  // Escape anywhere inside closes the panel, from a listener of its own, since it isn't a dialog.
  useEffect(() => {
    const element = panel.current;
    if (!element) return;
    function closeOnEscape(event: globalThis.KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      onClose();
    }
    element.addEventListener("keydown", closeOnEscape);
    return () => element.removeEventListener("keydown", closeOnEscape);
  }, [onClose]);

  useEffect(() => {
    newest.current?.scrollIntoView?.({ block: "end" });
  }, [entries, failure, ask.isPending]);

  function send(sent: Message[]) {
    setFailure(null);
    ask.mutate(sent, {
      onSuccess: ({ answer, looked_at }) =>
        setEntries((shown) => [...shown, { role: "assistant", content: answer, lookedAt: looked_at }]),
      onError: (error) => {
        if (error instanceof ApiError && error.kind === "connection") {
          // The backend can't be reached, so the question goes back in the box to send later (X21).
          setEntries((shown) => shown.slice(0, -1));
          setQuestion(sent.at(-1)?.content ?? "");
          setProblem(error.message);
          return;
        }
        setFailure({ message: error.message, sent });
      },
    });
  }

  function submit(text: string) {
    if (ask.isPending || !text.trim()) return;
    if (questionLength(text) > QUESTION_LIMIT) {
      setProblem(TOO_LONG);
      return;
    }
    const asked: Entry = { role: "user", content: text.trim() };
    setEntries((shown) => [...shown, asked]);
    setQuestion("");
    setProblem(null);
    send(toSend([...entries.map(({ role, content }) => ({ role, content })), asked]));
  }

  function newChat() {
    ask.reset();
    setEntries([]);
    setFailure(null);
    setProblem(null);
    questionBox.current?.focus();
  }

  return (
    <aside
      ref={panel}
      aria-label="Copilot"
      className="fixed right-6 bottom-[88px] z-40 flex h-[min(560px,calc(100vh-164px))] w-[400px] animate-fade-in flex-col rounded-panel bg-raised shadow-(--shadow-popover)"
    >
      <header className="flex-none px-4 pt-3.5 pb-2">
        <div className="flex items-center gap-2">
          <h2 className="flex-1 text-base leading-6 font-semibold">Copilot</h2>
          <button type="button" onClick={newChat} className={BUTTON}>
            New chat
          </button>
          <button ref={closeButton} type="button" onClick={onClose} className={BUTTON}>
            Close
          </button>
        </div>
        {/* On a line of its own, so a long name, such as google/gemma-4-26b-a4b-it:free, shows whole. */}
        {status.data && (
          <p className="num text-[13px] leading-[18px] font-semibold break-all text-muted">{status.data.model}</p>
        )}
      </header>

      <div role="log" aria-label="Conversation" className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-2">
        {entries.length === 0 && !notSetUp && <Welcome onAsk={submit} disabled={ask.isPending} />}
        {entries.map((entry, index) => (
          <Shown key={index} entry={entry} />
        ))}
        {ask.isPending && <p className="text-muted">Looking things up</p>}
        {failure && (
          <div>
            <p className="text-raspberry-text">{failure.message}</p>
            <button type="button" onClick={() => send(failure.sent)} className={`mt-2 ${BUTTON}`}>
              Try again
            </button>
          </div>
        )}
        <div ref={newest} />
      </div>

      {notSetUp ? (
        <p className="m-4 mt-2 flex-none rounded-card bg-page px-3 py-2.5">{notSetUp}</p>
      ) : (
        <QuestionBox
          box={questionBox}
          question={question}
          problem={problem}
          onChange={setQuestion}
          onSubmit={() => submit(question)}
        />
      )}
    </aside>
  );
}

function Welcome({ onAsk, disabled }: { onAsk: (question: string) => void; disabled: boolean }) {
  return (
    <div>
      <p className="text-muted">{FIRST_OPEN}</p>
      <div className="mt-3 flex flex-col items-start gap-2">
        {EXAMPLES.map((example) => (
          <button key={example} type="button" disabled={disabled} onClick={() => onAsk(example)} className={BUTTON}>
            {example}
          </button>
        ))}
      </div>
    </div>
  );
}

function Shown({ entry }: { entry: Entry }) {
  if (entry.role === "user") {
    return (
      <div className="flex justify-end">
        <p className="max-w-[85%] rounded-card bg-page px-3 py-2 break-words whitespace-pre-wrap">{entry.content}</p>
      </div>
    );
  }
  return (
    <div>
      <p className="break-words whitespace-pre-wrap">{entry.content}</p>
      {entry.lookedAt && entry.lookedAt.length > 0 && (
        <p className="mt-1 text-[13px] leading-[18px] font-semibold text-muted">
          Looked at: {entry.lookedAt.join(", ")}
        </p>
      )}
    </div>
  );
}

type BoxProps = {
  box: RefObject<HTMLTextAreaElement | null>;
  question: string;
  problem: string | null;
  onChange: (question: string) => void;
  onSubmit: () => void;
};

function QuestionBox({ box, question, problem, onChange, onSubmit }: BoxProps) {
  function sendOnEnter(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      onSubmit();
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    onSubmit();
  }

  return (
    <form onSubmit={submit} className="flex-none px-4 pt-2 pb-4">
      {problem && (
        <p role="alert" className="mb-2 text-[13px] leading-[18px] text-raspberry-text">
          {problem}
        </p>
      )}
      <div className="flex items-end gap-2">
        <textarea
          ref={box}
          aria-label="Ask a question"
          placeholder="Ask a question"
          rows={1}
          value={question}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={sendOnEnter}
          className="max-h-[120px] min-h-10 flex-1 resize-none rounded-control bg-page px-3 py-2.5 [field-sizing:content] placeholder:text-muted"
        />
        <button
          type="submit"
          className="h-10 flex-none rounded-control bg-sea-green px-4 font-semibold text-midnight hover:brightness-95"
        >
          Send
        </button>
      </div>
    </form>
  );
}
