"""The Copilot's model, from OpenRouter (J15 to J22): the key, the model and OpenRouter's address,
read when the app is made, and one request to its chat completions, in OpenAI's format.

The key goes in one request header and nowhere else: never in a reply, an error, the log or the
representation of anything here, so nothing the Copilot says can hold it (J22).
"""

import json
import os
from collections.abc import Mapping, Sequence
from dataclasses import dataclass, field
from typing import Any

import httpx

OPENROUTER = "https://openrouter.ai/api/v1"
DEFAULT_MODEL = "openrouter/free"
"""OpenRouter's router across its free models, which picks one that can use tools when tools are sent."""
TIMEOUT_SECONDS = 60.0

KEY_SETTING, MODEL_SETTING = "OPENROUTER_API_KEY", "OPENROUTER_MODEL"
STAND_IN_SETTING = "ACCOUNTABLE_OPENROUTER_URL"
"""Only the test runs set it, to point the backend at a stand-in for OpenRouter."""


@dataclass(frozen=True)
class Model:
    name: str
    key: str | None = field(default=None, repr=False)
    address: str = OPENROUTER
    transport: httpx.AsyncBaseTransport | None = field(default=None, repr=False, compare=False)
    """The unit tests' stand-in for OpenRouter. None reaches the address over the network."""

    @property
    def ready(self) -> bool:
        return self.key is not None


def load(env: Mapping[str, str] = os.environ) -> Model:
    """The key and model from the backend's own environment. Without a key the Copilot isn't set up (J18)."""
    return Model(
        name=env.get(MODEL_SETTING, "").strip() or DEFAULT_MODEL,
        key=env.get(KEY_SETTING, "").strip() or None,
        address=env.get(STAND_IN_SETTING, "").strip().rstrip("/") or OPENROUTER,
    )


@dataclass(frozen=True)
class ToolCall:
    id: str
    name: str
    arguments: str
    """JSON text, as the model wrote it, which the tool's own check reads."""


@dataclass(frozen=True)
class Reply:
    """The model's turn: tool calls to run, or the answer in words."""

    message: dict[str, Any]
    """The model's own message, to send back with the tools' replies."""
    tool_calls: Sequence[ToolCall]
    answer: str


REFUSALS = {
    "rate_limit": "The model's limit is used up for now. Try again in a minute. Free models allow 50 requests a day.",
    "bad_key": "OpenRouter didn't accept the key. Check OPENROUTER_API_KEY.",
    "no_credits": "The OpenRouter account is out of credits.",
    "no_tools": "This model can't look things up. Choose another with OPENROUTER_MODEL.",
    "unreachable": "Can't reach OpenRouter. Check your internet connection and try again.",
    "failed": "The Copilot couldn't answer. Try again.",
    "too_many_steps": "That took too many steps. Try a narrower question.",
}
"""What the panel says when the model can't answer, by reason (J19, J20)."""

_BY_STATUS = {
    401: "bad_key",
    402: "no_credits",
    403: "bad_key",
    404: "no_tools",
    408: "unreachable",
    429: "rate_limit",
    # "There is no available model provider that meets your routing requirements", such as tools.
    503: "no_tools",
}


class ModelRefused(Exception):
    def __init__(self, reason: str) -> None:
        super().__init__(reason)
        self.reason = reason
        self.words = REFUSALS[reason]


def _refusal(status: int, body: Mapping[str, Any]) -> str:
    if status == 400 and "tool" in json.dumps(body).lower():
        return "no_tools"
    return _BY_STATUS.get(status, "failed")


async def ask(model: Model, messages: Sequence[Mapping[str, Any]], tools: Sequence[Mapping[str, Any]]) -> Reply:
    """One request to the model. Every way it can fail becomes a ModelRefused with J19's words."""
    if model.key is None:
        raise ModelRefused("failed")
    body = {"model": model.name, "messages": list(messages), "tools": list(tools), "tool_choice": "auto"}
    try:
        async with httpx.AsyncClient(transport=model.transport, timeout=TIMEOUT_SECONDS) as client:
            response = await client.post(
                f"{model.address}/chat/completions", json=body, headers={"Authorization": f"Bearer {model.key}"}
            )
    except (httpx.TimeoutException, httpx.TransportError):
        raise ModelRefused("unreachable") from None
    return _reply(response)


def _reply(response: httpx.Response) -> Reply:
    try:
        body = response.json()
    except ValueError:
        raise ModelRefused(_refusal(response.status_code, {})) from None
    if not isinstance(body, dict):
        raise ModelRefused("failed")
    # OpenRouter can report a failure with a 200 and an error in the body, so the body's code counts too.
    error = body.get("error")
    if response.status_code != 200 or error:
        code = error.get("code") if isinstance(error, dict) else None
        raise ModelRefused(_refusal(code if isinstance(code, int) else response.status_code, body))
    return _turn(body)


def _text(function: Mapping[str, Any]) -> str:
    """The arguments as JSON text. Some models send them as an object rather than as text."""
    arguments = function.get("arguments") or "{}"
    return arguments if isinstance(arguments, str) else json.dumps(arguments)


def _content(content: Any) -> str:
    """The model's words. Most models send text, and some a list of parts, of which the text parts
    count. Anything else is no words, so with no tool calls either it's J19's failure."""
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        return "".join(
            part["text"]
            for part in content
            if isinstance(part, dict) and part.get("type") == "text" and isinstance(part.get("text"), str)
        )
    return ""


def _turn(body: Mapping[str, Any]) -> Reply:
    try:
        message = body["choices"][0]["message"]
        calls = [
            ToolCall(id=str(call["id"]), name=str(call["function"]["name"]), arguments=_text(call["function"]))
            for call in message.get("tool_calls") or ()
        ]
        answer = _content(message.get("content"))
    except (KeyError, IndexError, TypeError, AttributeError):
        raise ModelRefused("failed") from None
    if not calls and not answer.strip():
        raise ModelRefused("failed")
    return Reply(message=_sent_back(answer, calls), tool_calls=calls, answer=answer.strip())


def _sent_back(answer: str, calls: Sequence[ToolCall]) -> dict[str, Any]:
    """The model's turn as it goes back with the tools' replies: only what the format needs, so
    whatever else a model put in its message isn't sent on."""
    message: dict[str, Any] = {"role": "assistant", "content": answer or None}
    if calls:
        message["tool_calls"] = [
            {"id": call.id, "type": "function", "function": {"name": call.name, "arguments": call.arguments}}
            for call in calls
        ]
    return message
