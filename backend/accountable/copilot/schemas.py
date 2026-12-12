"""The Copilot's request and reply models, and the messages for its fields (J3, J17)."""

from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, Field

from accountable import api

QUESTION_LIMIT = 2_000
"""Characters in a question, once the spaces at its ends are gone (J3)."""
EARLIER_LIMIT = 20_000
"""Characters in each earlier question or answer."""
MESSAGES_LIMIT = 100
"""Questions and answers in a conversation, of which the model sees the last 20 (J17)."""

ASK = "Ask a question."
TOO_LONG = f"Keep the question to {QUESTION_LIMIT:,} characters or fewer."
TOO_MUCH = "That conversation is too long. Start a new chat."
FIELD_MESSAGES = {"messages": ASK, "role": ASK, "content": ASK}


class Message(api.Request):
    role: Literal["user", "assistant"]
    content: str


def _conversation(messages: list[Message]) -> list[Message]:
    """Ending with the question, from the teammate, within J3's and J17's limits."""
    if not messages or messages[-1].role != "user" or not messages[-1].content.strip():
        raise ValueError(ASK)
    if len(messages[-1].content.strip()) > QUESTION_LIMIT:
        raise ValueError(TOO_LONG)
    if len(messages) > MESSAGES_LIMIT or any(len(message.content) > EARLIER_LIMIT for message in messages[:-1]):
        raise ValueError(TOO_MUCH)
    return messages


class Chat(api.Request):
    messages: Annotated[list[Message], AfterValidator(_conversation)]


class Answer(BaseModel):
    answer: str
    """Plain text, which the panel shows as text (J11)."""
    looked_at: list[str]
    """What the tools read, in plain words, in the order they ran, each once (J9)."""


Copy = Literal["local", "shared"]


class Status(BaseModel):
    """Whether the Copilot is set up, and which model it uses. Never the key (J22)."""

    ready: bool
    model: str
    which_copy: Copy = Field(serialization_alias="copy")
    """Sent as copy, for the words that say it isn't set up (J18). A field can't be called copy,
    which pydantic's models already use."""
