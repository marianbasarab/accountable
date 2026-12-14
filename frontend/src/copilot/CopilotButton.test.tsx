import { act, screen, waitFor } from "@testing-library/react";
import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it } from "vitest";

import { SignedIn } from "../components/SignIn";
import { signOut } from "../lib/session";
import { holdSaves, mockApi, renderApp, startSignedIn, user, type Call } from "../test-utils";
import { CopilotButton } from "./CopilotButton";

const READY = { ready: true, model: "openrouter/free", copy: "local" };

let calls: Call[];

beforeEach(() => {
  calls = mockApi({
    "GET /copilot": READY,
    "POST /copilot/chat": { answer: "Profit this month is $4,250.00.", looked_at: ["profit for October 2026"] },
  });
});

function copilotButton() {
  return screen.getByRole("button", { name: "Copilot" });
}

describe("the Copilot's button", () => {
  it("opens the panel, with focus in the question box, and closes it again", async () => {
    renderApp(<CopilotButton />);
    expect(screen.queryByRole("complementary", { name: "Copilot" })).toBeNull();

    await user().click(copilotButton());

    expect(await screen.findByRole("complementary", { name: "Copilot" })).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole("textbox", { name: "Ask a question" }));
    const close = screen.getByRole("button", { name: "Close Copilot" });
    expect(close.getAttribute("aria-expanded")).toBe("true");

    await user().click(close);

    expect(screen.queryByRole("complementary", { name: "Copilot" })).toBeNull();
    expect(document.activeElement).toBe(copilotButton());
  });

  it.each(["Close", "Escape"])(
    "closes with %s from inside the panel, putting focus back on the button",
    async (how) => {
      renderApp(<CopilotButton />);
      await user().click(copilotButton());
      await screen.findByRole("complementary", { name: "Copilot" });

      if (how === "Close") await user().click(screen.getByRole("button", { name: "Close" }));
      else await user().keyboard("{Escape}");

      expect(screen.queryByRole("complementary", { name: "Copilot" })).toBeNull();
      expect(document.activeElement).toBe(copilotButton());
    },
  );

  it("without a key, focus rests on Close, Escape closes the panel, and it does again on opening once more", async () => {
    mockApi({ "GET /copilot": { ...READY, ready: false } });
    renderApp(<CopilotButton />);
    await user().click(copilotButton());
    const close = await screen.findByRole("button", { name: "Close" });
    await waitFor(() => expect(document.activeElement).toBe(close));

    await user().keyboard("{Escape}");
    expect(screen.queryByRole("complementary", { name: "Copilot" })).toBeNull();
    expect(document.activeElement).toBe(copilotButton());

    await user().click(copilotButton());
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Close" }));
    await user().keyboard("{Escape}");
    expect(document.activeElement).toBe(copilotButton());
  });

  it("reads whether it's set up only once opened, so a teammate who never opens it costs no read", async () => {
    renderApp(<CopilotButton />);
    expect(calls).toEqual([]);
    await user().click(copilotButton());
    await screen.findByText("openrouter/free");
    expect(calls.map(({ method, path }) => `${method} ${path}`)).toEqual(["GET /copilot"]);
  });

  it("keeps the conversation when the panel is closed and opened again", async () => {
    renderApp(<CopilotButton />);
    await user().click(copilotButton());
    await user().type(await screen.findByRole("textbox", { name: "Ask a question" }), "Profit?{Enter}");
    await screen.findByText("Profit this month is $4,250.00.");

    await user().click(screen.getByRole("button", { name: "Close Copilot" }));
    await user().click(copilotButton());

    expect(screen.getByText("Profit this month is $4,250.00.")).toBeTruthy();
    expect(screen.getByText("Profit?")).toBeTruthy();
  });
});

describe("the conversation and signing out (X4, U5)", () => {
  function showSignedIn() {
    startSignedIn("alex-token");
    render(
      <MemoryRouter>
        <SignedIn>
          <CopilotButton />
        </SignedIn>
      </MemoryRouter>,
    );
  }

  async function ask(question: string) {
    await user().click(await screen.findByRole("button", { name: "Copilot" }));
    await user().type(await screen.findByRole("textbox", { name: "Ask a question" }), `${question}{Enter}`);
  }

  async function changeHands() {
    await act(() => signOut());
    act(() => startSignedIn("dana-token"));
    await user().click(await screen.findByRole("button", { name: "Copilot" }));
    await screen.findByRole("complementary", { name: "Copilot" });
  }

  it("is gone for whoever signs in next", async () => {
    showSignedIn();
    await ask("Profit?");
    await screen.findByText("Profit this month is $4,250.00.");

    await changeHands();

    expect(screen.queryByText("Profit?")).toBeNull();
    expect(screen.queryByText("Profit this month is $4,250.00.")).toBeNull();
  });

  it("never shows an answer that arrives after sign-out", async () => {
    showSignedIn();
    const release = holdSaves();
    await ask("Profit?");
    expect(await screen.findByText("Looking things up")).toBeTruthy();

    await changeHands();
    act(() => release());
    await waitFor(() => expect(calls.filter(({ method }) => method === "POST")).toHaveLength(1));
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));

    expect(screen.queryByText("Profit this month is $4,250.00.")).toBeNull();
    expect(screen.queryByText("Looking things up")).toBeNull();
  });
});
