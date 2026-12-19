from __future__ import annotations

import json
import sqlite3
from pathlib import Path
from typing import Iterable

from .config import DATA_DIR
from .models import Incident, MemoryMatch


DB_PATH = DATA_DIR / "aftershock.db"


class Database:
    def __init__(self, db_path: Path = DB_PATH) -> None:
        self.db_path = db_path
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._init_schema()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path, check_same_thread=False)
        conn.row_factory = sqlite3.Row
        return conn

    def _init_schema(self) -> None:
        with self._connect() as conn:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS incidents (
                    id TEXT PRIMARY KEY,
                    title TEXT NOT NULL,
                    severity TEXT NOT NULL,
                    status TEXT NOT NULL,
                    affected_service TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL,
                    payload TEXT NOT NULL
                )
                """
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS memory_records (
                    memory_id TEXT PRIMARY KEY,
                    incident_id TEXT,
                    incident_title TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    payload TEXT NOT NULL
                )
                """
            )
            conn.commit()

    def save_incident(self, incident: Incident) -> None:
        payload = incident.model_dump_json()
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO incidents (id, title, severity, status, affected_service, created_at, updated_at, payload)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET
                    title = excluded.title,
                    severity = excluded.severity,
                    status = excluded.status,
                    affected_service = excluded.affected_service,
                    updated_at = excluded.updated_at,
                    payload = excluded.payload
                """,
                (
                    incident.id,
                    incident.title,
                    incident.severity,
                    incident.status,
                    incident.affected_service,
                    incident.created_at,
                    incident.updated_at,
                    payload,
                ),
            )
            conn.commit()

    def get_incident(self, incident_id: str) -> Incident | None:
        with self._connect() as conn:
            row = conn.execute("SELECT payload FROM incidents WHERE id = ?", (incident_id,)).fetchone()
        if not row:
            return None
        return Incident.model_validate_json(row["payload"])

    def list_incidents(self) -> list[Incident]:
        with self._connect() as conn:
            rows = conn.execute("SELECT payload FROM incidents ORDER BY created_at DESC").fetchall()
        return [Incident.model_validate_json(r["payload"]) for r in rows]

    def save_memory_record(self, memory: MemoryMatch) -> None:
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO memory_records (memory_id, incident_id, incident_title, created_at, payload)
                VALUES (?, ?, ?, ?, ?)
                ON CONFLICT(memory_id) DO UPDATE SET
                    incident_title = excluded.incident_title,
                    payload = excluded.payload
                """,
                (
                    memory.memory_id,
                    memory.incident_id,
                    memory.incident_title,
                    memory.created_at,
                    memory.model_dump_json(),
                ),
            )
            conn.commit()

    def list_memory_records(self) -> list[MemoryMatch]:
        with self._connect() as conn:
            rows = conn.execute("SELECT payload FROM memory_records ORDER BY created_at DESC").fetchall()
        return [MemoryMatch.model_validate_json(r["payload"]) for r in rows]

    def reset_demo_data(self, keep_ids: Iterable[str] = ()) -> None:
        keep = set(keep_ids)
        with self._connect() as conn:
            if keep:
                placeholders = ",".join("?" for _ in keep)
                conn.execute(f"DELETE FROM incidents WHERE id NOT IN ({placeholders})", tuple(keep))
                conn.execute(f"DELETE FROM memory_records WHERE incident_id NOT IN ({placeholders})", tuple(keep))
            else:
                conn.execute("DELETE FROM incidents")
                conn.execute("DELETE FROM memory_records")
            conn.commit()


db = Database()
