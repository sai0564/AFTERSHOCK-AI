from __future__ import annotations

import re
import uuid

from ..llm import groq_gateway
from ..models import AgentStepResult, EvidenceItem, Incident, utc_now_iso


ERROR_PATTERN = re.compile(r"\b(ERROR|FATAL|WARN|WARNING|TimeoutError|KeyError|ConnectionResetError|504|503|500)\b.*")
TS_PATTERN = re.compile(r"\b\d{2}:\d{2}:\d{2}Z?\b")


async def run_intake_agent(
    incident: Incident,
    extra_text: str = "",
    source_type: str = "text",
    filename: str | None = None,
    image_data_url: str | None = None,
) -> tuple[AgentStepResult, EvidenceItem | None]:
    started = utc_now_iso()
    mode = "deterministic"
    llm_error: str | None = None
    observed_facts: list[str] = []
    assumptions: list[str] = []
    missing_evidence: list[str] = []
    summary = ""

    combined_text = "\n".join(p for p in [incident.description, extra_text] if p.strip())

    if image_data_url:
        vision_data, used_groq, err = await groq_gateway.analyze_image(
            image_data_url=image_data_url,
            context_prompt=f"Incident: {incident.title}. Service: {incident.affected_service}. Notes: {extra_text}",
        )
        if used_groq and vision_data:
            mode = "groq"
            summary = str(vision_data.get("summary", "Visual evidence inspected via Groq Vision."))
            observed_facts = [str(x) for x in vision_data.get("observed_facts", [])]
            for e in vision_data.get("extracted_errors", []):
                observed_facts.append(f"Visual error: {e}")
            missing_evidence = [str(x) for x in vision_data.get("missing_evidence", [])]
            assumptions.append("Visual screenshot/photo is supporting evidence only, not standalone root-cause proof.")
        else:
            llm_error = err
            summary = (
                f"Uploaded visual evidence ({filename or source_type}). "
                f"Vision fallback active ({err or 'Groq vision unavailable'}); image attached for operator review."
            )
            observed_facts = [f"Image file '{filename or 'camera-capture.png'}' attached via {source_type} input."]
            assumptions = ["Cannot extract text/metrics from image without a supported Groq Vision model."]
            missing_evidence = ["Configure a vision-capable Groq model for automated OCR, or paste log lines."]
    else:
        text_for_analysis = combined_text.strip() or f"Incident '{incident.title}' reported on {incident.affected_service} (severity={incident.severity})."
        errors = ERROR_PATTERN.findall(text_for_analysis)
        timestamps = TS_PATTERN.findall(text_for_analysis)
        lines = [line.strip() for line in text_for_analysis.splitlines() if line.strip()]
        error_lines = [l for l in lines if ERROR_PATTERN.search(l)][:6]

        llm_res, used_groq, err = await groq_gateway.chat_json(
            system_prompt=(
                "You are the Incident Intake Agent for AFTERSHOCK AI. Normalize only the provided incident description and logs. "
                "Never invent logs, timestamps, metrics, or services that are not present in the input. "
                "Return strict JSON with keys: summary (string), observed_facts (array of strings), "
                "extracted_services (array of strings), missing_evidence (array of strings)."
            ),
            user_prompt=(
                f"Title: {incident.title}\nService: {incident.affected_service}\nSeverity: {incident.severity}\n"
                f"Input:\n{text_for_analysis[:4000]}"
            ),
        )
        if used_groq and llm_res:
            mode = "groq"
            summary = str(llm_res.get("summary", ""))
            observed_facts = [str(x) for x in llm_res.get("observed_facts", [])]
            missing_evidence = [str(x) for x in llm_res.get("missing_evidence", [])]
        else:
            llm_error = err
            summary = (
                f"Normalized {source_type} intake for {incident.affected_service} "
                f"({len(lines)} lines, {len(error_lines)} error/warn signatures)."
            )
            observed_facts = error_lines or lines[:4]
            if timestamps:
                observed_facts.append(f"Observed timestamps: {', '.join(timestamps[:4])}")
            if not error_lines:
                missing_evidence.append("Detailed stack trace or DB/service error logs not yet attached.")
            if errors:
                assumptions.append(f"Detected error indicators: {', '.join(sorted(set(errors)))}")

    evidence_item = None
    if extra_text.strip() or image_data_url or source_type != "text" or incident.description.strip():
        evidence_item = EvidenceItem(
            id=f"ev-{uuid.uuid4().hex[:8]}",
            source_type=source_type if source_type in {"text", "voice", "log", "screenshot", "camera"} else "text",
            filename=filename,
            summary=summary or f"Intake evidence for {incident.title}",
            observed_facts=observed_facts,
            assumptions=assumptions,
            missing_evidence=missing_evidence,
            raw_excerpt=combined_text[:1500] if not image_data_url else extra_text[:500],
            image_preview_data_url=image_data_url,
        )

    step = AgentStepResult(
        agent_id="intake",
        agent_name="Incident Intake Agent",
        role="Normalizes text, voice, logs, and camera/screenshot inputs",
        status="completed",
        execution_mode=mode,
        started_at=started,
        finished_at=utc_now_iso(),
        summary=summary or f"Structured intake completed for {incident.affected_service}.",
        output={
            "severity": incident.severity,
            "affected_service": incident.affected_service,
            "observed_facts_count": len(observed_facts),
            "source_type": source_type,
            "fallback_used": mode != "groq",
            "llm_error": llm_error,
        },
    )
    return step, evidence_item
