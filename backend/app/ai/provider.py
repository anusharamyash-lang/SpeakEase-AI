import json
from collections.abc import AsyncIterator

import httpx

from app.ai.errors import AINotConfigured, AIProviderError
from app.core.config import settings

NOT_CONFIGURED = (
    "Add OPENAI_API_KEY to the backend environment. "
    "SpeakEase will not invent a conversation while the model is unconfigured."
)


class OpenAIProvider:
    """OpenAI-compatible chat, transcription, and speech. The base URL is configurable."""

    # Current Groq models in preference order (fastest/cheapest first)
    # Updated Dec 2025 — llama3-8b-8192 and llama3-70b-8192 are decommissioned
    GROQ_FALLBACK_MODELS = [
        "llama-3.1-8b-instant",       # fast, free tier
        "openai/gpt-oss-20b",         # dev plan
        "openai/gpt-oss-120b",        # dev plan, more capable
        "llama-3.3-70b-versatile",    # enterprise
        "qwen/qwen3.8-27b",           # dev plan alternative
    ]

    def __init__(self) -> None:
        self.base_url = settings.openai_base_url.rstrip("/")
        self.key = settings.openai_api_key.strip()
        self._model = settings.openai_chat_model
        self._is_groq = "groq" in self.base_url.lower()

    @property
    def configured(self) -> bool:
        return bool(self.key)

    def _require(self) -> None:
        if not self.configured:
            raise AINotConfigured(NOT_CONFIGURED)

    def _headers(self) -> dict[str, str]:
        return {"Authorization": f"Bearer {self.key}"}

    async def _working_model(self) -> str:
        """For Groq: try configured model first, fall back through known free models."""
        if not self._is_groq:
            return self._model
        # Try the configured model — if it fails with a 404/model-not-found we try the next
        return self._model  # will be retried in complete() on failure

    async def complete(
        self,
        messages: list[dict],
        *,
        temperature: float = 0.7,
        json_mode: bool = False,
        max_tokens: int = 700,
    ) -> str:
        self._require()
        models_to_try = (
            [self._model] + [m for m in self.GROQ_FALLBACK_MODELS if m != self._model]
            if self._is_groq
            else [self._model]
        )
        last_error = None
        for model in models_to_try:
            payload = {
                "model": model,
                "messages": messages,
                "temperature": temperature,
                "max_tokens": max_tokens,
            }
            if json_mode:
                payload["response_format"] = {"type": "json_object"}
            try:
                async with httpx.AsyncClient(timeout=90) as client:
                    response = await client.post(
                        f"{self.base_url}/chat/completions",
                        headers=self._headers(),
                        json=payload,
                    )
            except httpx.HTTPError as exc:
                raise AIProviderError("The language model could not be reached. Check the network and OPENAI_BASE_URL.") from exc
            if response.status_code == 404 or (
                response.status_code == 400
                and b"does not exist" in response.content
            ):
                # This model isn't available — try next
                last_error = _provider_message(response)
                # Update internal model to the working one next time
                continue
            if response.status_code >= 400:
                raise AIProviderError(_provider_message(response))
            data = response.json()
            try:
                content = data["choices"][0]["message"]["content"] or ""
                # Remember the working model
                if model != self._model:
                    self._model = model
                return content
            except (KeyError, IndexError, TypeError) as exc:
                raise AIProviderError("The language model returned an unexpected response.") from exc
        raise AIProviderError(
            f"No available model worked. Last error: {last_error}. "
            f"Check your Groq plan at console.groq.com/settings/limits"
        )

    async def stream_chat(self, messages: list[dict], *, temperature: float = 0.7, max_tokens: int = 700) -> AsyncIterator[str]:
        self._require()
        payload = {
            "model": self._model,
            "messages": messages,
            "temperature": temperature,
            "max_tokens": max_tokens,
            "stream": True,
        }
        try:
            async with httpx.AsyncClient(timeout=90) as client:
                async with client.stream(
                    "POST",
                    f"{self.base_url}/chat/completions",
                    headers=self._headers(),
                    json=payload,
                ) as response:
                    if response.status_code >= 400:
                        body = await response.aread()
                        raise AIProviderError(_provider_message_bytes(response.status_code, body))
                    async for line in response.aiter_lines():
                        if not line or not line.startswith("data:"):
                            continue
                        data = line[5:].strip()
                        if data == "[DONE]":
                            break
                        try:
                            chunk = json.loads(data)
                            delta = chunk["choices"][0]["delta"].get("content") or ""
                        except (json.JSONDecodeError, KeyError, IndexError, TypeError):
                            continue
                        if delta:
                            yield delta
        except AIProviderError:
            raise
        except httpx.HTTPError as exc:
            raise AIProviderError("The language model stream was interrupted.") from exc

    async def transcribe(self, audio: bytes, filename: str = "speech.wav") -> dict:
        self._require()
        files = {"file": (filename, audio, "audio/wav")}
        data = {"model": settings.openai_stt_model, "language": "en", "response_format": "verbose_json"}
        try:
            async with httpx.AsyncClient(timeout=120) as client:
                response = await client.post(
                    f"{self.base_url}/audio/transcriptions",
                    headers=self._headers(),
                    data=data,
                    files=files,
                )
        except httpx.HTTPError as exc:
            raise AIProviderError("Speech recognition could not be reached.") from exc
        if response.status_code >= 400:
            raise AIProviderError(_provider_message(response))
        payload = response.json()
        text = (payload.get("text") or "").strip()
        segments = payload.get("segments") or []
        duration = payload.get("duration")
        return {"text": text, "segments": segments, "duration": duration}

    async def synthesize(self, text: str, *, voice: str, speed: float) -> bytes:
        tts_key = settings.effective_tts_key
        if not tts_key:
            raise AINotConfigured(
                "Text-to-speech is not configured. "
                "Groq does not provide TTS. Add OPENAI_TTS_KEY (an OpenAI key) to backend/.env, "
                "or add AZURE_SPEECH_KEY + AZURE_SPEECH_REGION for Azure voices. "
                "Without TTS the AI reply is shown as text only."
            )
        tts_base = settings.effective_tts_base_url
        spoken = text.strip()
        if len(spoken) > 1800:
            spoken = spoken[:1800]
        payload = {
            "model": settings.openai_tts_model,
            "input": spoken,
            "voice": voice or "nova",
            "speed": max(0.7, min(speed, 1.2)),
            "response_format": "mp3",
        }
        try:
            async with httpx.AsyncClient(timeout=90) as client:
                response = await client.post(
                    f"{tts_base}/audio/speech",
                    headers={"Authorization": f"Bearer {tts_key}"},
                    json=payload,
                )
        except httpx.HTTPError as exc:
            raise AIProviderError("Speech generation could not be reached.") from exc
        if response.status_code >= 400:
            raise AIProviderError(_provider_message(response))
        return response.content


def _provider_message(response: httpx.Response) -> str:
    return _provider_message_bytes(response.status_code, response.content)


def _provider_message_bytes(status_code: int, body: bytes) -> str:
    try:
        payload = json.loads(body.decode())
        message = payload.get("error", {}).get("message") or payload.get("detail")
        if message:
            return f"The AI provider returned an error: {message}"
    except (json.JSONDecodeError, UnicodeDecodeError, AttributeError):
        pass
    return f"The AI provider returned status {status_code}."


def parse_json_content(text: str) -> dict:
    cleaned = text.strip()
    if cleaned.startswith("```"):
        cleaned = cleaned.strip("`")
        cleaned = cleaned.removeprefix("json").strip()
    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start < 0 or end <= start:
        raise AIProviderError("The model did not return the expected JSON assessment.")
    try:
        value = json.loads(cleaned[start : end + 1])
    except json.JSONDecodeError as exc:
        raise AIProviderError("The model returned malformed JSON.") from exc
    if not isinstance(value, dict):
        raise AIProviderError("The model returned JSON that was not an object.")
    return value


provider = OpenAIProvider()
