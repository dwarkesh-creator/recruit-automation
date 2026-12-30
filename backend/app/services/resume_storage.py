"""
Encrypted resume storage service using Fernet (AES-128-CBC + HMAC-SHA256).
- Encryption key loaded strictly from RESUME_ENCRYPTION_KEY in backend/.env.
- Validates extension, MIME hint, magic bytes, and size limit (default 10 MB).
- Stores encrypted blobs under random UUID filenames (never trusts user filenames).
"""

from pathlib import Path
import re
import uuid
import zipfile
import io

from cryptography.fernet import Fernet, InvalidToken

from app.core.env_loader import get_env_int, get_required_env, resolve_backend_path

ALLOWED_EXTENSIONS = {"pdf", "docx"}
ALLOWED_CONTENT_TYPES = {
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/octet-stream",  # Verified via magic bytes below
}


def get_fernet() -> Fernet:
    key = get_required_env("RESUME_ENCRYPTION_KEY")
    return Fernet(key.encode("utf-8"))


def get_upload_root() -> Path:
    root = resolve_backend_path("SECURE_UPLOAD_DIR", "uploads/secure")
    root.mkdir(parents=True, exist_ok=True)
    return root


def get_max_resume_bytes() -> int:
    return get_env_int("MAX_RESUME_BYTES", 10 * 1024 * 1024)


def sanitize_display_filename(filename: str, ext: str) -> str:
    base = Path(filename or f"resume.{ext}").name
    base = re.sub(r"[^\w.\- ()]", "_", base).strip()
    if not base.lower().endswith(f".{ext}"):
        base = f"{Path(base).stem or 'resume'}.{ext}"
    return base[:120]


def validate_resume_bytes(filename: str, content_type: str, data: bytes) -> str:
    if not data:
        raise ValueError("Uploaded file is empty.")
    max_bytes = get_max_resume_bytes()
    if len(data) > max_bytes:
        raise ValueError(f"Resume exceeds maximum allowed size of {max_bytes // (1024 * 1024)} MB.")

    ext = Path(filename or "").suffix.lower().lstrip(".")
    if ext not in ALLOWED_EXTENSIONS:
        raise ValueError("Only PDF and DOCX files are allowed.")

    if content_type and content_type.lower() not in ALLOWED_CONTENT_TYPES:
        raise ValueError("Unsupported file type. Upload a valid PDF or DOCX resume.")

    if ext == "pdf":
        if not data[:5] == b"%PDF-":
            raise ValueError("Invalid PDF file signature.")
    elif ext == "docx":
        if not data[:2] == b"PK":
            raise ValueError("Invalid DOCX file signature.")
        try:
            with zipfile.ZipFile(io.BytesIO(data)) as zf:
                names = set(zf.namelist())
                if "word/document.xml" not in names:
                    raise ValueError("Invalid DOCX archive (missing document body).")
        except zipfile.BadZipFile:
            raise ValueError("Corrupted or invalid DOCX file.")

    return ext


def save_encrypted_resume(user_id: int, raw_bytes: bytes, ext: str) -> str:
    """Encrypt bytes with Fernet and write to uploads/secure/{user_id}/{uuid}.enc."""
    user_dir = get_upload_root() / str(user_id)
    user_dir.mkdir(parents=True, exist_ok=True)

    storage_key = f"{user_id}/{uuid.uuid4().hex}.{ext}.enc"
    dest = (get_upload_root() / storage_key).resolve()
    # Guard against path traversal
    if get_upload_root().resolve() not in dest.parents:
        raise ValueError("Invalid storage path.")

    encrypted = get_fernet().encrypt(raw_bytes)
    dest.write_bytes(encrypted)
    return storage_key


def read_decrypted_resume(storage_key: str) -> bytes:
    target = (get_upload_root() / storage_key).resolve()
    if get_upload_root().resolve() not in target.parents or not target.exists():
        raise FileNotFoundError("Encrypted resume file not found.")
    try:
        return get_fernet().decrypt(target.read_bytes())
    except InvalidToken as exc:
        raise RuntimeError("Could not decrypt resume. Check RESUME_ENCRYPTION_KEY.") from exc


def delete_encrypted_file(storage_key: str) -> None:
    if not storage_key:
        return
    try:
        target = (get_upload_root() / storage_key).resolve()
        if get_upload_root().resolve() not in target.parents:
            return
        if target.exists():
            target.unlink()
        parent = target.parent
        if parent != get_upload_root().resolve() and parent.exists() and not any(parent.iterdir()):
            parent.rmdir()
    except OSError:
        pass
