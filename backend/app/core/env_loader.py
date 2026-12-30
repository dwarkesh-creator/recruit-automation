"""
Minimal stdlib .env loader for local Phase 1 & 2 backend modules.
Secrets are loaded strictly from environment / backend/.env — never hardcoded.
"""

from pathlib import Path
import os

_BACKEND_DIR = Path(__file__).resolve().parents[2]
_ENV_FILE = _BACKEND_DIR / ".env"
_LOADED = False


def load_backend_env() -> None:
    global _LOADED
    if _LOADED:
        return
    _LOADED = True
    if not _ENV_FILE.exists():
        return
    for raw_line in _ENV_FILE.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip().strip('"').strip("'")
        if key and key not in os.environ:
            os.environ[key] = value


def get_backend_dir() -> Path:
    return _BACKEND_DIR


def get_required_env(name: str) -> str:
    load_backend_env()
    val = os.environ.get(name, "").strip()
    if not val:
        raise RuntimeError(
            f"Missing required secret '{name}'. Add it to backend/.env (see backend/.env.example)."
        )
    return val


def get_env_int(name: str, default: int) -> int:
    load_backend_env()
    raw = os.environ.get(name, "").strip()
    if not raw:
        return default
    try:
        return int(raw)
    except ValueError:
        return default


def resolve_backend_path(env_name: str, default_rel: str) -> Path:
    load_backend_env()
    raw = os.environ.get(env_name, "").strip() or default_rel
    p = Path(raw)
    return p if p.is_absolute() else (_BACKEND_DIR / p).resolve()
