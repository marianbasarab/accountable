import { useMutation, useQuery } from "@tanstack/react-query";

import { api } from "../lib/api";

/** Whether the Copilot is set up, and which model it uses. Never the key (J22). */
export type CopilotStatus = { ready: boolean; model: string; copy: "local" | "shared" };

/** A question or an answer, as the backend takes the conversation. */
export type Message = { role: "user" | "assistant"; content: string };

export type Answer = { answer: string; looked_at: string[] };

/** Characters in a question, once the spaces at its ends are gone, as the backend counts them (J3). */
export const QUESTION_LIMIT = 2_000;

/**
 * Read once a session, when the panel first opens, so a teammate who never opens it costs no read.
 * The backend reads the key when it starts, so it can't change while the page is open.
 */
export function useCopilotStatus(enabled: boolean) {
  return useQuery({
    queryKey: ["copilot"],
    queryFn: () => api<CopilotStatus>("/copilot"),
    enabled,
    staleTime: Infinity,
  });
}

/**
 * Sends the conversation, ending with the question. Never tried again by itself, since each try
 * costs a request to the model, and it changes nothing, so nothing is read again after it.
 */
export function useAsk() {
  return useMutation({
    mutationFn: (messages: Message[]) => api<Answer>("/copilot/chat", { method: "POST", body: { messages } }),
    retry: 0,
  });
}

/** The question's length as the backend counts it: in characters, not UTF-16 code units. */
export function questionLength(question: string) {
  return [...question.trim()].length;
}
