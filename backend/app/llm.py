from __future__ import annotations

import json
import logging
from datetime import datetime, timezone
from typing import Any

from groq import AsyncGroq

from .config import settings

logger = logging.getLogger("aftershock.llm")


class GroqGateway:
    def __init__(self) -> None:
        self.total_calls: int = 0
        self.successful_calls: int = 0
        self.failed_calls: int = 0
        self.last_call_ok: bool | None = None
        self.last_error: str | None = None
        self.last_model_used: str | None = None
        self.last_call_at: str | None = None
        self.model_verified: bool | None = None

    def is_configured(self) -> bool:
        return bool(settings.groq_api_key.strip())

    def reset_telemetry(self) -> None:
        self.total_calls = 0
        self.successful_calls = 0
        self.failed_calls = 0
        self.last_call_ok = None
        self.last_error = None
        self.last_model_used = None
        self.last_call_at = None
        self.model_verified = None

    def _client(self) -> AsyncGroq:
        return AsyncGroq(api_key=settings.groq_api_key.strip(), timeout=20.0, max_retries=0)

    def _record_success(self, model: str) -> None:
        self.total_calls += 1
        self.successful_calls += 1
        self.last_call_ok = True
        self.last_error = None
        self.last_model_used = model
        self.last_call_at = datetime.now(timezone.utc).isoformat()
        self.model_verified = True

    def _record_failure(self, model: str, err: str) -> None:
        self.total_calls += 1
        self.failed_calls += 1
        self.last_call_ok = False
        self.last_error = err
        self.last_model_used = model
        self.last_call_at = datetime.now(timezone.utc).isoformat()

    async def verify_configured_model(self) -> tuple[bool, str | None]:
        """Verify that the configured Groq key can reach Groq and access groq_text_model."""
        if not self.is_configured():
            self.model_verified = False
            self.last_error = "GROQ_API_KEY not configured"
            return False, self.last_error
        try:
            models_resp = await self._client().models.list()
            ids = {m.id for m in (models_resp.data or [])}
            if settings.groq_text_model in ids:
                self.model_verified = True
                self.last_error = None
                return True, None
            err = (
                f"Configured model '{settings.groq_text_model}' is not available on this Groq key. "
                f"Available chat models include: {', '.join(sorted(ids)[:6])}"
            )
            self.model_verified = False
            self.last_error = err
            return False, err
        except Exception as exc:
            err = str(exc)
            self.model_verified = False
            self.last_error = err
            logger.warning("Groq model verification failed: %s", exc)
            return False, err

    def status_summary(self) -> dict[str, Any]:
        if not self.is_configured():
            llm_status = "unconfigured"
        elif self.last_call_ok is False or self.model_verified is False:
            llm_status = "fallback_deterministic"
        elif self.successful_calls > 0:
            llm_status = "active_verified"
        else:
            llm_status = "configured_idle"

        return {
            "llm_status": llm_status,
            "llm_successful_calls": self.successful_calls,
            "llm_failed_calls": self.failed_calls,
            "llm_last_error": self.last_error,
            "llm_last_model": self.last_model_used or (settings.groq_text_model if self.is_configured() else None),
        }

    async def chat_json(
        self,
        system_prompt: str,
        user_prompt: str,
        temperature: float = 0.2,
    ) -> tuple[dict[str, Any] | None, bool, str | None]:
        if not self.is_configured():
            return None, False, "GROQ_API_KEY not configured"
        model = settings.groq_text_model
        base_sys = system_prompt if "json" in system_prompt.lower() else f"{system_prompt}\nRespond with valid JSON only."
        sys_msg = f"{base_sys} Keep JSON values concise."
        extra_kwargs: dict[str, Any] = {}
        if "gpt-oss" in model.lower():
            extra_kwargs["reasoning_effort"] = "low"
        try:
            response = await self._client().chat.completions.create(
                model=model,
                messages=[
                    {"role": "system", "content": sys_msg},
                    {"role": "user", "content": user_prompt},
                ],
                temperature=temperature,
                response_format={"type": "json_object"},
                **extra_kwargs,
            )
            raw = response.choices[0].message.content or "{}"
            parsed = json.loads(raw)
            if not isinstance(parsed, dict):
                raise ValueError("Groq response JSON was not an object")
            self._record_success(model)
            return parsed, True, None
        except Exception as exc:
            err = str(exc)
            logger.warning("Groq JSON call failed (%s): %s", model, exc)
            self._record_failure(model, err)
            return None, False, err

    async def chat_text(
        self,
        system_prompt: str,
        user_prompt: str,
        temperature: float = 0.25,
        history: list[dict[str, str]] | None = None,
    ) -> tuple[str | None, bool, str | None]:
        if not self.is_configured():
            return None, False, "GROQ_API_KEY not configured"
        model = settings.groq_text_model
        extra_kwargs: dict[str, Any] = {}
        if "gpt-oss" in model.lower():
            extra_kwargs["reasoning_effort"] = "low"
        messages: list[dict[str, str]] = [{"role": "system", "content": system_prompt}]
        if history:
            for turn in history[-6:]:
                role = turn.get("role", "")
                content = turn.get("content", "")
                if role in {"user", "assistant"} and content:
                    messages.append({"role": role, "content": content})
        messages.append({"role": "user", "content": user_prompt})
        try:
            response = await self._client().chat.completions.create(
                model=model,
                messages=messages,
                temperature=temperature,
                **extra_kwargs,
            )
            text = (response.choices[0].message.content or "").strip()
            self._record_success(model)
            return text, True, None
        except Exception as exc:
            err = str(exc)
            logger.warning("Groq text call failed (%s): %s", model, exc)
            self._record_failure(model, err)
            return None, False, err

    async def analyze_image(
        self,
        image_data_url: str,
        context_prompt: str,
    ) -> tuple[dict[str, Any] | None, bool, str | None]:
        if not self.is_configured():
            return None, False, "GROQ_API_KEY not configured"
        model = settings.groq_vision_model
        try:
            prompt = (
                "You are AFTERSHOCK AI Visual Evidence Analyst. Inspect this operational screenshot or photo. "
                "Return strict JSON with keys: "
                "summary (string), observed_facts (array of strings strictly visible in the image), "
                "extracted_errors (array of strings), affected_services_hint (array of strings), "
                "missing_evidence (array of strings). Never claim a photo proves root cause.\n\n"
                f"Context: {context_prompt}"
            )
            response = await self._client().chat.completions.create(
                model=model,
                messages=[
                    {
                        "role": "user",
                        "content": [
                            {"type": "text", "text": prompt},
                            {"type": "image_url", "image_url": {"url": image_data_url}},
                        ],
                    }
                ],
                temperature=0.1,
                response_format={"type": "json_object"},
            )
            raw = response.choices[0].message.content or "{}"
            parsed = json.loads(raw)
            self._record_success(model)
            return parsed, True, None
        except Exception as exc:
            err = str(exc)
            logger.warning("Groq vision call failed (%s): %s", model, exc)
            self._record_failure(model, err)
            return None, False, err


groq_gateway = GroqGateway()
