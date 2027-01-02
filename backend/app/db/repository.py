"""
Single database access layer for Phase 1 & 2 (SQLite now, swappable to Postgres later).
All queries are strictly scoped by user_id so no user can ever access another user's records.
"""

from contextlib import contextmanager
from datetime import datetime, timezone
import json
from pathlib import Path
import sqlite3
from typing import Any, Dict, List, Optional

from app.core.env_loader import resolve_backend_path


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


class AppRepository:
    """Repository wrapping SQLite tables behind clean CRUD methods."""

    def __init__(self, db_path: Optional[Path] = None):
        self.db_path = db_path or resolve_backend_path("SQLITE_DB_PATH", "data/recruitos.db")
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._init_schema()

    @contextmanager
    def _conn(self):
        conn = sqlite3.connect(str(self.db_path), timeout=15)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON;")
        conn.execute("PRAGMA journal_mode = WAL;")
        try:
            yield conn
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()

    def _init_schema(self) -> None:
        with self._conn() as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS users (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
                    password_hash TEXT NOT NULL,
                    full_name TEXT NOT NULL,
                    phone TEXT,
                    is_active INTEGER NOT NULL DEFAULT 1,
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS candidate_profiles (
                    user_id INTEGER PRIMARY KEY,
                    degree TEXT,
                    specialization TEXT,
                    institution TEXT,
                    cgpa REAL,
                    graduation_year INTEGER,
                    technical_skills_json TEXT NOT NULL DEFAULT '[]',
                    preferences_json TEXT NOT NULL DEFAULT '{}',
                    onboarding_completed INTEGER NOT NULL DEFAULT 0,
                    updated_at TEXT NOT NULL,
                    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS resumes (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    user_id INTEGER NOT NULL,
                    storage_key TEXT NOT NULL UNIQUE,
                    file_name TEXT NOT NULL,
                    file_type TEXT NOT NULL,
                    size_bytes INTEGER NOT NULL,
                    parsed_data_json TEXT NOT NULL DEFAULT '{}',
                    ats_score REAL,
                    is_active INTEGER NOT NULL DEFAULT 1,
                    uploaded_at TEXT NOT NULL,
                    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS saved_jobs (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    user_id INTEGER NOT NULL,
                    job_key TEXT NOT NULL,
                    external_id TEXT NOT NULL,
                    company_name TEXT NOT NULL,
                    job_title TEXT NOT NULL,
                    location TEXT,
                    work_type TEXT,
                    package_text TEXT,
                    application_url TEXT NOT NULL,
                    source TEXT NOT NULL,
                    required_skills_json TEXT NOT NULL DEFAULT '[]',
                    description_excerpt TEXT,
                    recruiter_contact_json TEXT,
                    match_score REAL,
                    status TEXT NOT NULL DEFAULT 'saved',
                    saved_at TEXT NOT NULL,
                    applied_at TEXT,
                    UNIQUE(user_id, job_key),
                    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS swipes (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    user_id INTEGER NOT NULL,
                    job_key TEXT NOT NULL,
                    external_id TEXT NOT NULL,
                    action TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    UNIQUE(user_id, job_key),
                    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS gmail_connections (
                    user_id INTEGER PRIMARY KEY,
                    credentials_ciphertext TEXT NOT NULL,
                    connected_at TEXT NOT NULL,
                    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS gmail_oauth_states (
                    state_hash TEXT PRIMARY KEY,
                    user_id INTEGER NOT NULL,
                    expires_at TEXT NOT NULL,
                    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS email_drafts (
                    user_id INTEGER NOT NULL,
                    job_key TEXT NOT NULL,
                    to_email TEXT NOT NULL DEFAULT '',
                    subject TEXT NOT NULL DEFAULT '',
                    body TEXT NOT NULL DEFAULT '',
                    resume_id INTEGER,
                    updated_at TEXT NOT NULL,
                    sent_at TEXT,
                    PRIMARY KEY (user_id, job_key),
                    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS email_send_guard (
                    user_id INTEGER NOT NULL,
                    job_key TEXT NOT NULL,
                    status TEXT NOT NULL,
                    started_at TEXT NOT NULL,
                    sent_at TEXT,
                    error TEXT,
                    PRIMARY KEY (user_id, job_key),
                    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
                );
                """
            )
            saved_job_columns = {row["name"] for row in conn.execute("PRAGMA table_info(saved_jobs)").fetchall()}
            for column in ("deadline_at", "oa_at", "interview_at"):
                if column not in saved_job_columns:
                    conn.execute(f"ALTER TABLE saved_jobs ADD COLUMN {column} TEXT")

    # ── Users ──

    def create_user(self, email: str, password_hash: str, full_name: str, phone: Optional[str] = None) -> Dict[str, Any]:
        now = _utc_now()
        clean_email = email.strip().lower()
        with self._conn() as conn:
            cur = conn.execute(
                """
                INSERT INTO users (email, password_hash, full_name, phone, is_active, created_at)
                VALUES (?, ?, ?, ?, 1, ?)
                """,
                (clean_email, password_hash, full_name.strip(), (phone or "").strip() or None, now),
            )
            user_id = cur.lastrowid
            conn.execute(
                """
                INSERT INTO candidate_profiles (user_id, technical_skills_json, preferences_json, onboarding_completed, updated_at)
                VALUES (?, '[]', '{}', 0, ?)
                """,
                (user_id, now),
            )
        return self.get_user_by_id(user_id)  # type: ignore[return-value]

    def get_user_by_email(self, email: str) -> Optional[Dict[str, Any]]:
        with self._conn() as conn:
            row = conn.execute(
                "SELECT * FROM users WHERE email = ?",
                (email.strip().lower(),),
            ).fetchone()
        return dict(row) if row else None

    def get_user_by_id(self, user_id: int) -> Optional[Dict[str, Any]]:
        with self._conn() as conn:
            row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        return dict(row) if row else None

    # ── Candidate Profile ──

    def _row_to_profile(self, row: sqlite3.Row) -> Dict[str, Any]:
        return {
            "user_id": row["user_id"],
            "degree": row["degree"] or "",
            "specialization": row["specialization"] or "",
            "institution": row["institution"] or "",
            "cgpa": row["cgpa"],
            "graduation_year": row["graduation_year"],
            "technical_skills": json.loads(row["technical_skills_json"] or "[]"),
            "preferences": json.loads(row["preferences_json"] or "{}"),
            "onboarding_completed": bool(row["onboarding_completed"]),
            "updated_at": row["updated_at"],
        }

    def get_profile(self, user_id: int) -> Dict[str, Any]:
        with self._conn() as conn:
            row = conn.execute(
                "SELECT * FROM candidate_profiles WHERE user_id = ?",
                (user_id,),
            ).fetchone()
            user_row = conn.execute(
                "SELECT full_name, email, phone FROM users WHERE id = ?",
                (user_id,),
            ).fetchone()
        if not row:
            return {
                "user_id": user_id,
                "full_name": user_row["full_name"] if user_row else "",
                "email": user_row["email"] if user_row else "",
                "phone": user_row["phone"] if user_row else "",
                "degree": "",
                "specialization": "",
                "institution": "",
                "cgpa": None,
                "graduation_year": None,
                "technical_skills": [],
                "preferences": {},
                "onboarding_completed": False,
                "updated_at": _utc_now(),
            }
        data = self._row_to_profile(row)
        data["full_name"] = user_row["full_name"] if user_row else ""
        data["email"] = user_row["email"] if user_row else ""
        data["phone"] = user_row["phone"] if user_row else ""
        return data

    def upsert_profile(self, user_id: int, payload: Dict[str, Any]) -> Dict[str, Any]:
        now = _utc_now()
        existing = self.get_profile(user_id)
        degree = payload.get("degree", existing.get("degree"))
        specialization = payload.get("specialization", existing.get("specialization"))
        institution = payload.get("institution", existing.get("institution"))
        cgpa = payload.get("cgpa", existing.get("cgpa"))
        graduation_year = payload.get("graduation_year", existing.get("graduation_year"))
        skills = payload.get("technical_skills", existing.get("technical_skills", []))
        prefs = payload.get("preferences", existing.get("preferences", {}))
        onboarding = payload.get("onboarding_completed", existing.get("onboarding_completed", False))
        full_name = payload.get("full_name")

        # Deduplicate skills while preserving order
        dedup_skills: List[str] = []
        seen = set()
        for s in skills or []:
            clean = str(s).strip()
            if clean and clean.lower() not in seen:
                seen.add(clean.lower())
                dedup_skills.append(clean)

        with self._conn() as conn:
            if full_name is not None and str(full_name).strip():
                conn.execute(
                    "UPDATE users SET full_name = ? WHERE id = ?",
                    (str(full_name).strip(), user_id),
                )
            conn.execute(
                """
                INSERT INTO candidate_profiles (
                    user_id, degree, specialization, institution, cgpa, graduation_year,
                    technical_skills_json, preferences_json, onboarding_completed, updated_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(user_id) DO UPDATE SET
                    degree = excluded.degree,
                    specialization = excluded.specialization,
                    institution = excluded.institution,
                    cgpa = excluded.cgpa,
                    graduation_year = excluded.graduation_year,
                    technical_skills_json = excluded.technical_skills_json,
                    preferences_json = excluded.preferences_json,
                    onboarding_completed = excluded.onboarding_completed,
                    updated_at = excluded.updated_at
                """,
                (
                    user_id,
                    (degree or "").strip() or None,
                    (specialization or "").strip() or None,
                    (institution or "").strip() or None,
                    float(cgpa) if cgpa not in (None, "") else None,
                    int(graduation_year) if graduation_year not in (None, "") else None,
                    json.dumps(dedup_skills),
                    json.dumps(prefs or {}),
                    1 if onboarding else 0,
                    now,
                ),
            )
        return self.get_profile(user_id)

    # ── Resumes ──

    def save_gmail_connection(self, user_id: int, credentials_ciphertext: str) -> None:
        with self._conn() as conn:
            conn.execute(
                """INSERT INTO gmail_connections (user_id, credentials_ciphertext, connected_at)
                   VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET
                   credentials_ciphertext = excluded.credentials_ciphertext,
                   connected_at = excluded.connected_at""",
                (user_id, credentials_ciphertext, _utc_now()),
            )

    def get_gmail_connection(self, user_id: int) -> Optional[Dict[str, Any]]:
        with self._conn() as conn:
            row = conn.execute("SELECT * FROM gmail_connections WHERE user_id = ?", (user_id,)).fetchone()
        return dict(row) if row else None

    def delete_gmail_connection(self, user_id: int) -> None:
        with self._conn() as conn:
            conn.execute("DELETE FROM gmail_connections WHERE user_id = ?", (user_id,))

    def create_gmail_oauth_state(self, state_hash: str, user_id: int, expires_at: str) -> None:
        with self._conn() as conn:
            conn.execute("DELETE FROM gmail_oauth_states WHERE expires_at < ?", (_utc_now(),))
            conn.execute(
                "INSERT INTO gmail_oauth_states (state_hash, user_id, expires_at) VALUES (?, ?, ?)",
                (state_hash, user_id, expires_at),
            )

    def consume_gmail_oauth_state(self, state_hash: str) -> Optional[int]:
        with self._conn() as conn:
            conn.execute("BEGIN IMMEDIATE")
            row = conn.execute(
                "SELECT user_id, expires_at FROM gmail_oauth_states WHERE state_hash = ?", (state_hash,)
            ).fetchone()
            conn.execute("DELETE FROM gmail_oauth_states WHERE state_hash = ?", (state_hash,))
        if not row or row["expires_at"] < _utc_now():
            return None
        return int(row["user_id"])

    def get_email_draft(self, user_id: int, job_key: str) -> Optional[Dict[str, Any]]:
        with self._conn() as conn:
            row = conn.execute(
                "SELECT * FROM email_drafts WHERE user_id = ? AND job_key = ?", (user_id, job_key)
            ).fetchone()
        return dict(row) if row else None

    def save_email_draft(self, user_id: int, draft: Dict[str, Any]) -> Dict[str, Any]:
        now = _utc_now()
        with self._conn() as conn:
            conn.execute(
                """INSERT INTO email_drafts (user_id, job_key, to_email, subject, body, resume_id, updated_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?)
                   ON CONFLICT(user_id, job_key) DO UPDATE SET to_email = excluded.to_email,
                   subject = excluded.subject, body = excluded.body, resume_id = excluded.resume_id,
                   updated_at = excluded.updated_at""",
                (user_id, draft["job_key"], draft["to_email"], draft["subject"], draft["body"], draft.get("resume_id"), now),
            )
            row = conn.execute(
                "SELECT * FROM email_drafts WHERE user_id = ? AND job_key = ?", (user_id, draft["job_key"])
            ).fetchone()
        return dict(row)

    def get_email_send_status(self, user_id: int, job_key: str) -> Optional[Dict[str, Any]]:
        with self._conn() as conn:
            row = conn.execute(
                "SELECT status, started_at, sent_at, error FROM email_send_guard WHERE user_id = ? AND job_key = ?",
                (user_id, job_key),
            ).fetchone()
        return dict(row) if row else None

    def reserve_email_send(self, user_id: int, job_key: str, daily_cap: int = 20) -> Dict[str, Any]:
        now = datetime.now(timezone.utc)
        now_iso = now.isoformat()
        day_start = now.replace(hour=0, minute=0, second=0, microsecond=0).isoformat()
        with self._conn() as conn:
            conn.execute("BEGIN IMMEDIATE")
            existing = conn.execute(
                "SELECT status, sent_at FROM email_send_guard WHERE user_id = ? AND job_key = ?",
                (user_id, job_key),
            ).fetchone()
            if existing and existing["status"] in {"sending", "uncertain", "sent"}:
                return {"ok": False, "reason": "already_sent" if existing["status"] == "sent" else "send_in_progress", "sent_at": existing["sent_at"]}
            count = conn.execute(
                "SELECT COUNT(*) AS n FROM email_send_guard WHERE user_id = ? AND status IN ('sending', 'uncertain', 'sent') AND started_at >= ?",
                (user_id, day_start),
            ).fetchone()["n"]
            if count >= daily_cap:
                return {"ok": False, "reason": "daily_cap"}
            conn.execute(
                """INSERT INTO email_send_guard (user_id, job_key, status, started_at, sent_at, error)
                   VALUES (?, ?, 'sending', ?, NULL, NULL)
                   ON CONFLICT(user_id, job_key) DO UPDATE SET status = 'sending', started_at = excluded.started_at,
                   sent_at = NULL, error = NULL""",
                (user_id, job_key, now_iso),
            )
        return {"ok": True}

    def finish_email_send(self, user_id: int, job_key: str, status: str, error: Optional[str] = None) -> str:
        finished_at = _utc_now()
        with self._conn() as conn:
            conn.execute(
                "UPDATE email_send_guard SET status = ?, sent_at = ?, error = ? WHERE user_id = ? AND job_key = ?",
                (status, finished_at if status == "sent" else None, error, user_id, job_key),
            )
            if status == "sent":
                conn.execute(
                    "UPDATE email_drafts SET sent_at = ? WHERE user_id = ? AND job_key = ?",
                    (finished_at, user_id, job_key),
                )
        return finished_at

    def _row_to_resume(self, row: sqlite3.Row, include_parsed: bool = True) -> Dict[str, Any]:
        item: Dict[str, Any] = {
            "id": row["id"],
            "file_name": row["file_name"],
            "file_type": row["file_type"],
            "size_bytes": row["size_bytes"],
            "ats_score": row["ats_score"],
            "is_active": bool(row["is_active"]),
            "uploaded_at": row["uploaded_at"],
            "encrypted": True,
        }
        if include_parsed:
            item["parsed_data"] = json.loads(row["parsed_data_json"] or "{}")
        return item

    def create_resume(
        self,
        user_id: int,
        storage_key: str,
        file_name: str,
        file_type: str,
        size_bytes: int,
        parsed_data: Dict[str, Any],
        ats_score: Optional[float],
        make_active: bool = True,
    ) -> Dict[str, Any]:
        now = _utc_now()
        with self._conn() as conn:
            if make_active:
                conn.execute("UPDATE resumes SET is_active = 0 WHERE user_id = ?", (user_id,))
            cur = conn.execute(
                """
                INSERT INTO resumes (
                    user_id, storage_key, file_name, file_type, size_bytes,
                    parsed_data_json, ats_score, is_active, uploaded_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    user_id,
                    storage_key,
                    file_name,
                    file_type,
                    size_bytes,
                    json.dumps(parsed_data),
                    ats_score,
                    1 if make_active else 0,
                    now,
                ),
            )
            resume_id = cur.lastrowid
        return self.get_resume(user_id, resume_id)  # type: ignore[return-value]

    def list_resumes(self, user_id: int) -> List[Dict[str, Any]]:
        with self._conn() as conn:
            rows = conn.execute(
                "SELECT * FROM resumes WHERE user_id = ? ORDER BY uploaded_at DESC",
                (user_id,),
            ).fetchall()
        return [self._row_to_resume(r, include_parsed=True) for r in rows]

    def get_resume(self, user_id: int, resume_id: int) -> Optional[Dict[str, Any]]:
        with self._conn() as conn:
            row = conn.execute(
                "SELECT * FROM resumes WHERE id = ? AND user_id = ?",
                (resume_id, user_id),
            ).fetchone()
        return self._row_to_resume(row, include_parsed=True) if row else None

    def get_resume_with_storage_key(self, user_id: int, resume_id: int) -> Optional[Dict[str, Any]]:
        with self._conn() as conn:
            row = conn.execute(
                "SELECT * FROM resumes WHERE id = ? AND user_id = ?",
                (resume_id, user_id),
            ).fetchone()
        if not row:
            return None
        data = self._row_to_resume(row, include_parsed=True)
        data["storage_key"] = row["storage_key"]
        return data

    def get_active_resume(self, user_id: int) -> Optional[Dict[str, Any]]:
        with self._conn() as conn:
            row = conn.execute(
                "SELECT * FROM resumes WHERE user_id = ? AND is_active = 1 ORDER BY uploaded_at DESC LIMIT 1",
                (user_id,),
            ).fetchone()
        return self._row_to_resume(row, include_parsed=True) if row else None

    def delete_resume(self, user_id: int, resume_id: int) -> Optional[str]:
        with self._conn() as conn:
            row = conn.execute(
                "SELECT storage_key FROM resumes WHERE id = ? AND user_id = ?",
                (resume_id, user_id),
            ).fetchone()
            if not row:
                return None
            storage_key = row["storage_key"]
            conn.execute(
                "DELETE FROM resumes WHERE id = ? AND user_id = ?",
                (resume_id, user_id),
            )
            # Promote newest remaining resume if any
            conn.execute(
                """
                UPDATE resumes SET is_active = 1
                WHERE id = (
                    SELECT id FROM resumes WHERE user_id = ? ORDER BY uploaded_at DESC LIMIT 1
                )
                """,
                (user_id,),
            )
        return storage_key

    # ── Saved Jobs ──

    def _row_to_saved_job(self, row: sqlite3.Row) -> Dict[str, Any]:
        return {
            "id": row["id"],
            "job_key": row["job_key"],
            "job_id": row["external_id"],
            "external_id": row["external_id"],
            "company_name": row["company_name"],
            "job_title": row["job_title"],
            "location": row["location"],
            "work_type": row["work_type"],
            "package_text": row["package_text"],
            "application_url": row["application_url"],
            "source": row["source"],
            "required_skills": json.loads(row["required_skills_json"] or "[]"),
            "description_excerpt": row["description_excerpt"],
            "recruiter_contact": json.loads(row["recruiter_contact_json"]) if row["recruiter_contact_json"] else None,
            "match_score": row["match_score"],
            "status": row["status"],
            "saved_at": row["saved_at"],
            "applied_at": row["applied_at"],
            "deadline_at": row["deadline_at"],
            "oa_at": row["oa_at"],
            "interview_at": row["interview_at"],
            "is_demo": False,
        }

    def list_saved_jobs(self, user_id: int) -> List[Dict[str, Any]]:
        with self._conn() as conn:
            rows = conn.execute(
                "SELECT * FROM saved_jobs WHERE user_id = ? ORDER BY saved_at DESC",
                (user_id,),
            ).fetchall()
        return [self._row_to_saved_job(r) for r in rows]

    def upsert_saved_job(self, user_id: int, item: Dict[str, Any]) -> Dict[str, Any]:
        now = _utc_now()
        with self._conn() as conn:
            conn.execute(
                """
                INSERT INTO saved_jobs (
                    user_id, job_key, external_id, company_name, job_title, location,
                    work_type, package_text, application_url, source, required_skills_json,
                    description_excerpt, recruiter_contact_json, match_score, status, saved_at, applied_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'saved', ?, NULL)
                ON CONFLICT(user_id, job_key) DO UPDATE SET
                    company_name = excluded.company_name,
                    job_title = excluded.job_title,
                    location = excluded.location,
                    work_type = excluded.work_type,
                    package_text = excluded.package_text,
                    application_url = excluded.application_url,
                    required_skills_json = excluded.required_skills_json,
                    description_excerpt = excluded.description_excerpt,
                    recruiter_contact_json = excluded.recruiter_contact_json,
                    match_score = excluded.match_score
                """,
                (
                    user_id,
                    item["job_key"],
                    str(item["external_id"]),
                    item["company_name"],
                    item["job_title"],
                    item.get("location"),
                    item.get("work_type"),
                    item.get("package_text"),
                    item["application_url"],
                    item.get("source") or "live",
                    json.dumps(item.get("required_skills") or []),
                    item.get("description_excerpt"),
                    json.dumps(item["recruiter_contact"]) if item.get("recruiter_contact") else None,
                    item.get("match_score"),
                    now,
                ),
            )
            row = conn.execute(
                "SELECT * FROM saved_jobs WHERE user_id = ? AND job_key = ?",
                (user_id, item["job_key"]),
            ).fetchone()
        return self._row_to_saved_job(row)

    def update_saved_job_status(self, user_id: int, saved_id: int, status: str) -> Optional[Dict[str, Any]]:
        allowed_statuses = {"saved", "applied", "shortlisted", "interview", "offer", "rejected"}
        if status not in allowed_statuses:
            raise ValueError("Unsupported application status")
        now = _utc_now()
        with self._conn() as conn:
            conn.execute(
                """
                UPDATE saved_jobs
                SET status = ?,
                    applied_at = CASE
                        WHEN ? = 'saved' THEN NULL
                        ELSE COALESCE(applied_at, ?)
                    END
                WHERE id = ? AND user_id = ?
                """,
                (status, status, now, saved_id, user_id),
            )
            row = conn.execute(
                "SELECT * FROM saved_jobs WHERE id = ? AND user_id = ?",
                (saved_id, user_id),
            ).fetchone()
        return self._row_to_saved_job(row) if row else None

    def update_saved_job_dates(self, user_id: int, saved_id: int, dates: Dict[str, Optional[str]]) -> Optional[Dict[str, Any]]:
        allowed = {"deadline_at", "oa_at", "interview_at"}
        if set(dates) != allowed:
            raise ValueError("All application date fields are required")
        with self._conn() as conn:
            conn.execute(
                "UPDATE saved_jobs SET deadline_at = ?, oa_at = ?, interview_at = ? WHERE id = ? AND user_id = ?",
                (dates["deadline_at"], dates["oa_at"], dates["interview_at"], saved_id, user_id),
            )
            row = conn.execute(
                "SELECT * FROM saved_jobs WHERE id = ? AND user_id = ?",
                (saved_id, user_id),
            ).fetchone()
        return self._row_to_saved_job(row) if row else None

    def delete_saved_job(self, user_id: int, saved_id: int) -> bool:
        with self._conn() as conn:
            cur = conn.execute(
                "DELETE FROM saved_jobs WHERE id = ? AND user_id = ?",
                (saved_id, user_id),
            )
        return cur.rowcount > 0

    def delete_saved_job_by_key(self, user_id: int, job_key: str) -> bool:
        with self._conn() as conn:
            cur = conn.execute(
                "DELETE FROM saved_jobs WHERE user_id = ? AND job_key = ?",
                (user_id, job_key),
            )
        return cur.rowcount > 0

    # ── Swipes ──

    def list_swipes(self, user_id: int) -> List[Dict[str, Any]]:
        with self._conn() as conn:
            rows = conn.execute(
                "SELECT job_key, external_id, action, created_at FROM swipes WHERE user_id = ? ORDER BY created_at DESC",
                (user_id,),
            ).fetchall()
        return [dict(r) for r in rows]

    def record_swipe(self, user_id: int, job_key: str, external_id: str, action: str) -> None:
        now = _utc_now()
        clean_action = "interested" if action in ("interested", "right") else "skip"
        with self._conn() as conn:
            conn.execute(
                """
                INSERT INTO swipes (user_id, job_key, external_id, action, created_at)
                VALUES (?, ?, ?, ?, ?)
                ON CONFLICT(user_id, job_key) DO UPDATE SET
                    action = excluded.action,
                    created_at = excluded.created_at
                """,
                (user_id, job_key, str(external_id), clean_action, now),
            )

    def delete_swipe(self, user_id: int, job_key: str) -> bool:
        with self._conn() as conn:
            cur = conn.execute(
                "DELETE FROM swipes WHERE user_id = ? AND job_key = ?",
                (user_id, job_key),
            )
        return cur.rowcount > 0

    # ── Data Deletion ──

    def wipe_user_data(self, user_id: int, delete_account: bool = False) -> List[str]:
        """Delete all profile data, parsed resumes, saved jobs, and swipes for a user. Returns storage keys to unlink."""
        with self._conn() as conn:
            rows = conn.execute(
                "SELECT storage_key FROM resumes WHERE user_id = ?",
                (user_id,),
            ).fetchall()
            storage_keys = [r["storage_key"] for r in rows]

            conn.execute("DELETE FROM resumes WHERE user_id = ?", (user_id,))
            conn.execute("DELETE FROM saved_jobs WHERE user_id = ?", (user_id,))
            conn.execute("DELETE FROM swipes WHERE user_id = ?", (user_id,))

            if delete_account:
                conn.execute("DELETE FROM candidate_profiles WHERE user_id = ?", (user_id,))
                conn.execute("DELETE FROM users WHERE id = ?", (user_id,))
            else:
                conn.execute(
                    """
                    UPDATE candidate_profiles
                    SET degree = NULL, specialization = NULL, institution = NULL,
                        cgpa = NULL, graduation_year = NULL,
                        technical_skills_json = '[]', preferences_json = '{}',
                        onboarding_completed = 0, updated_at = ?
                    WHERE user_id = ?
                    """,
                    (_utc_now(), user_id),
                )
        return storage_keys


_repo_instance: Optional[AppRepository] = None


def get_repository() -> AppRepository:
    global _repo_instance
    if _repo_instance is None:
        _repo_instance = AppRepository()
    return _repo_instance
