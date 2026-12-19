from __future__ import annotations

import logging
import re
import uuid
from typing import Any

import httpx
from hindsight_client import Hindsight

from .config import settings
from .db import db
from .models import MemoryMatch

logger = logging.getLogger("aftershock.memory")

TOKEN_RE = re.compile(r"[a-z0-9_-]{3,}")


def _tokenize(text: str) -> set[str]:
    return set(TOKEN_RE.findall(text.lower()))


class HindsightMemoryStore:
    def __init__(self) -> None:
        self._client: Hindsight | None = None
        self._connected: bool = False
        self._detail: str = "Not initialized"

    async def initialize(self) -> None:
        await self._probe_hindsight()
        await self.seed_baseline_if_empty()

    async def reconfigure(self) -> None:
        await self._probe_hindsight()

    async def shutdown(self) -> None:
        self._client = None

    def status(self) -> tuple[bool, str]:
        return self._connected, self._detail

    async def _probe_hindsight(self) -> None:
        base_url = settings.hindsight_base_url.strip().rstrip("/")
        if not base_url:
            self._connected = False
            self._client = None
            self._detail = "HINDSIGHT_BASE_URL not configured; using SQLite operational memory store"
            return

        try:
            async with httpx.AsyncClient(timeout=2.0) as http:
                headers = {}
                if settings.hindsight_api_key:
                    headers["Authorization"] = f"Bearer {settings.hindsight_api_key}"
                resp = await http.get(f"{base_url}/health", headers=headers)
                if resp.status_code >= 500:
                    raise RuntimeError(f"HTTP {resp.status_code}")

            self._client = Hindsight(
                base_url=base_url,
                api_key=settings.hindsight_api_key or None,
                timeout=15.0,
            )
            self._connected = True
            self._detail = f"Connected to Hindsight API at {base_url} (bank={settings.hindsight_bank_id})"
        except Exception as exc:
            self._client = None
            self._connected = False
            self._detail = (
                f"Hindsight server unreachable at {base_url} ({type(exc).__name__}); "
                "using SQLite operational memory fallback"
            )

    async def seed_baseline_if_empty(self) -> None:
        existing = db.list_memory_records()
        if existing:
            return

        baseline = MemoryMatch(
            memory_id="mem-baseline-089",
            incident_id="INC-2026-089",
            incident_title="Prior Checkout Latency Spike & DB Connection Saturation",
            summary=(
                "api-gateway experienced 504 timeouts while postgres-primary hit 97/100 connections. "
                "Engineers initially ran restart_app on api-gateway, which only gave ~30 seconds of temporary relief "
                "before connection pool exhaustion returned."
            ),
            root_cause="Unbounded SQLAlchemy QueuePool + leaked idle-in-transaction sessions on postgres-primary",
            attempted_actions=["restart_app"],
            successful_action="",
            failed_actions=["restart_app"],
            relevance_score=0.84,
            why_relevant="Same postgres-primary + api-gateway connection slot saturation signature.",
            source="hindsight",
        )
        await self.retain_incident_memory(baseline)

    def build_failed_attempt_record(
        self,
        incident_id: str,
        incident_title: str,
        failed_action: str,
        observation: str,
    ) -> MemoryMatch:
        return MemoryMatch(
            memory_id=f"mem-fail-{uuid.uuid4().hex[:6]}",
            incident_id=incident_id,
            incident_title=f"{incident_title} (Failed Action Observation)",
            summary=observation,
            root_cause="Ineffective remediation observed in simulation",
            attempted_actions=[failed_action],
            successful_action="",
            failed_actions=[failed_action],
            relevance_score=0.92,
            why_relevant=f"Recorded failed/temporary action '{failed_action}' during {incident_id}.",
            source="hindsight",
        )

    async def retain_incident_memory(self, record: MemoryMatch) -> tuple[bool, str]:
        db.save_memory_record(record)
        if not self._client or not self._connected:
            return False, "Saved to SQLite operational archive (Hindsight server offline)"

        content = (
            f"Incident {record.incident_id or record.memory_id}: {record.incident_title}. "
            f"Summary: {record.summary}. Root Cause: {record.root_cause}. "
            f"Failed/Temporary Actions: {', '.join(record.failed_actions) or 'none'}. "
            f"Verified Successful Fix: {record.successful_action or 'none'}."
        )
        try:
            await self._client.aretain(
                bank_id=settings.hindsight_bank_id,
                content=content,
                document_id=record.memory_id,
                context="aftershock_operational_incident",
                metadata={
                    "memory_id": record.memory_id,
                    "incident_id": record.incident_id or "",
                    "successful_action": record.successful_action,
                    "failed_actions": ",".join(record.failed_actions),
                },
                tags=["incident", record.incident_id or "ops"],
            )
            return True, f"Retained in Hindsight bank '{settings.hindsight_bank_id}'"
        except Exception as exc:
            logger.warning("Hindsight retain failed: %s", exc)
            return False, f"Hindsight retain error ({exc}); saved to SQLite archive"

    async def recall_memories(
        self,
        query: str,
        service_hint: str = "",
        top_k: int = 5,
    ) -> tuple[list[MemoryMatch], bool]:
        local_records = db.list_memory_records()
        by_id = {r.memory_id: r for r in local_records}

        if self._client and self._connected:
            try:
                resp = await self._client.arecall(
                    bank_id=settings.hindsight_bank_id,
                    query=query,
                    budget="mid",
                    max_tokens=2048,
                )
                results = getattr(resp, "results", None) or []
                matched: list[MemoryMatch] = []
                seen_ids: set[str] = set()
                for idx, item in enumerate(results):
                    meta = getattr(item, "metadata", None) or {}
                    doc_id = getattr(item, "document_id", None) or meta.get("memory_id")
                    text = getattr(item, "text", "") or ""
                    score = max(0.55, round(0.96 - idx * 0.06, 2))
                    if doc_id and doc_id in by_id and doc_id not in seen_ids:
                        rec = by_id[doc_id].model_copy()
                        rec.relevance_score = score
                        rec.source = "hindsight"
                        matched.append(rec)
                        seen_ids.add(doc_id)
                    elif text and doc_id not in seen_ids:
                        matched.append(
                            MemoryMatch(
                                memory_id=str(doc_id or f"hs-{idx}"),
                                incident_id=meta.get("incident_id"),
                                incident_title="Hindsight Recalled Experience",
                                summary=text,
                                root_cause="",
                                successful_action=meta.get("successful_action", ""),
                                failed_actions=[x for x in meta.get("failed_actions", "").split(",") if x],
                                relevance_score=score,
                                why_relevant="Retrieved via Hindsight semantic/temporal recall.",
                                source="hindsight",
                            )
                        )
                        if doc_id:
                            seen_ids.add(doc_id)
                if matched:
                    return matched[:top_k], True
            except Exception as exc:
                logger.warning("Hindsight recall failed, falling back to local index: %s", exc)

        # Deterministic similarity fallback over persisted operational records
        q_tokens = _tokenize(f"{query} {service_hint}")
        scored: list[tuple[float, MemoryMatch]] = []
        for rec in local_records:
            rec_tokens = _tokenize(
                f"{rec.incident_title} {rec.summary} {rec.root_cause} {rec.successful_action} {' '.join(rec.failed_actions)}"
            )
            overlap = len(q_tokens & rec_tokens)
            union = max(1, len(q_tokens | rec_tokens))
            sim = min(0.97, round(0.35 + (overlap / min(8, len(q_tokens) or 1)) * 0.62, 2))
            if overlap >= 1:
                copy = rec.model_copy()
                copy.relevance_score = sim
                copy.source = "local_record"
                scored.append((sim + (overlap / union), copy))

        scored.sort(key=lambda pair: pair[0], reverse=True)
        return [item for _, item in scored[:top_k]], False

    async def reflect_on_incident(self, query: str) -> str | None:
        if not self._client or not self._connected:
            return None
        try:
            resp = await self._client.areflect(
                bank_id=settings.hindsight_bank_id,
                query=query,
                budget="low",
            )
            return getattr(resp, "text", None) or str(resp)
        except Exception as exc:
            logger.warning("Hindsight reflect failed: %s", exc)
            return None


memory_store = HindsightMemoryStore()
