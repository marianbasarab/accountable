"""The Copilot's routes (X1 to X22): whether it's set up, and a question answered from the records.

The answer is rounds of model requests and tool calls, at most MAX_REQUESTS, then the model's words.
Nothing here reads or writes the database, or takes the write lock: the tools read the app's own
GET routes as the teammate, and the browser holds the conversation, so the backend keeps nothing.
"""

from datetime import date
from typing import Any

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse

from accountable import api, auth
from accountable.copilot import openrouter, schemas, tools
from accountable.copilot.instructions import instructions

router = APIRouter(prefix="/copilot")

MAX_REQUESTS = 8
"""Requests to the model for one answer, one for each round of tools (X16, X20)."""
SENT_MESSAGES = 20
"""The questions and answers the model sees, the newest of the conversation (X17)."""

NOT_SET_UP = {
    "local": "The Copilot isn't set up yet. Add OPENROUTER_API_KEY to .env, then restart Accountable.",
    "shared": "The Copilot isn't set up yet. Ask whoever runs Accountable to add an OpenRouter key.",
}


def _model(request: Request) -> openrouter.Model:
    return request.app.state.copilot


def _copy(request: Request) -> schemas.Copy:
    return "local" if isinstance(request.app.state.sign_in, auth.LocalSignIn) else "shared"


def _refusal(status: int, words: str, reason: str) -> JSONResponse:
    return JSONResponse({"detail": words, "reason": reason}, status_code=status)


@router.get("")
def status(request: Request) -> schemas.Status:
    model = _model(request)
    return schemas.Status(ready=model.ready, model=model.name, which_copy=_copy(request))


@router.post("/chat", response_model=schemas.Answer)
async def chat(body: schemas.Chat, request: Request, today: api.Today) -> Any:
    model = _model(request)
    if not model.ready:
        return _refusal(503, NOT_SET_UP[_copy(request)], "not_set_up")
    try:
        async with tools.Reader(request.app, request.headers["authorization"]) as reader:
            return await _answer(model, reader, body.messages, today=today)
    except openrouter.ModelRefused as refused:
        return _refusal(502, refused.words, refused.reason)


async def _answer(
    model: openrouter.Model, reader: tools.Reader, messages: list[schemas.Message], *, today: date
) -> schemas.Answer:
    conversation: list[dict[str, Any]] = [
        {"role": "system", "content": instructions(today, await reader.name())},
        *({"role": message.role, "content": message.content} for message in messages[-SENT_MESSAGES:]),
    ]
    looked_at: list[str] = []
    for _ in range(MAX_REQUESTS):
        reply = await openrouter.ask(model, conversation, tools.SCHEMAS)
        if not reply.tool_calls:
            return schemas.Answer(answer=reply.answer, looked_at=looked_at)
        conversation.append(reply.message)
        for call in reply.tool_calls:
            ran = await reader.run(call.name, call.arguments)
            conversation.append({"role": "tool", "tool_call_id": call.id, "content": ran.content})
            if ran.looked_at is not None and ran.looked_at not in looked_at:
                looked_at.append(ran.looked_at)
    raise openrouter.ModelRefused("too_many_steps")
