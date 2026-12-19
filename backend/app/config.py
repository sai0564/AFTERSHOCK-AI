import os
import shutil
from pathlib import Path
from pydantic import AliasChoices, Field
from pydantic_settings import BaseSettings, SettingsConfigDict


ROOT_DIR = Path(__file__).resolve().parents[2]
BACKEND_DIR = Path(__file__).resolve().parents[1]
_BUNDLED_DATA_DIR = BACKEND_DIR / "data"
if os.environ.get("VERCEL"):
    DATA_DIR = Path("/tmp/aftershock_data")
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    _bundled_db = _BUNDLED_DATA_DIR / "aftershock.db"
    _tmp_db = DATA_DIR / "aftershock.db"
    if _bundled_db.exists() and not _tmp_db.exists():
        shutil.copy2(_bundled_db, _tmp_db)
else:
    DATA_DIR = _BUNDLED_DATA_DIR
    DATA_DIR.mkdir(parents=True, exist_ok=True)


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=[str(ROOT_DIR / ".env"), str(BACKEND_DIR / ".env")],
        env_file_encoding="utf-8",
        extra="ignore",
    )

    groq_api_key: str = ""
    groq_text_model: str = Field(
        default="openai/gpt-oss-120b",
        validation_alias=AliasChoices("GROQ_TEXT_MODEL", "GROQ_MODEL"),
    )
    groq_vision_model: str = "meta-llama/llama-4-scout-17b-16e-instruct"

    hindsight_mode: str = "embedded"  # "embedded" or "remote"
    hindsight_base_url: str = "http://localhost:8888"
    hindsight_api_key: str = ""
    hindsight_bank_id: str = "aftershock-ops"

    backend_host: str = "127.0.0.1"
    backend_port: int = 8000
    frontend_origin: str = "http://localhost:3000"


settings = Settings()
