from typing import Literal

from pydantic import BaseModel, Field

Provider = Literal["openai", "anthropic", "gemini"]


class PlaygroundIn(BaseModel):
    provider: Provider
    prompt: str = Field(min_length=1, max_length=20000)
    model: str | None = Field(default=None, max_length=100)
    temperature: float = Field(default=0.7, ge=0, le=2)
    max_tokens: int = Field(default=4096, ge=1, le=16000)


class PlaygroundOut(BaseModel):
    provider: Provider
    model: str
    output: str
