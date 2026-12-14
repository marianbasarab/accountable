import { MessageCircle, X } from "lucide-react";
import { useRef, useState } from "react";

import { CopilotPanel } from "./CopilotPanel";

/**
 * The round button in the bottom-right corner of every signed-in screen, which App.tsx hands the
 * shell (X1). Once opened, the panel stays mounted while it's closed, so its conversation is still
 * there when it opens again, until the session ends (X4).
 */
export function CopilotButton() {
  const [open, setOpen] = useState(false);
  const [opened, setOpened] = useState(false);
  const button = useRef<HTMLButtonElement>(null);

  function toggle() {
    setOpened(true);
    setOpen((was) => !was);
  }

  function close() {
    setOpen(false);
    button.current?.focus();
  }

  // The button comes before the panel, so the keyboard reaches it first, then the panel's controls (X1).
  return (
    <>
      <button
        ref={button}
        type="button"
        aria-label={open ? "Close Copilot" : "Copilot"}
        aria-expanded={open}
        onClick={toggle}
        className="fixed right-6 bottom-6 z-40 inline-flex size-12 items-center justify-center rounded-full bg-sea-green text-midnight shadow-(--shadow-popover) hover:brightness-95"
      >
        {open ? <X aria-hidden size={24} /> : <MessageCircle aria-hidden size={24} />}
      </button>
      {opened && (
        <div hidden={!open}>
          <CopilotPanel open={open} onClose={close} />
        </div>
      )}
    </>
  );
}
