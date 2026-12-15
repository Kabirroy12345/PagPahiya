from pathlib import Path
from typing import List
from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


ROOT_DIR = Path(__file__).resolve().parents[3]
BACKEND_DIR = Path(__file__).resolve().parents[2]

INSECURE_SECRET_PREFIXES = ("change-me", "dev-pagpahiya")


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=[str(ROOT_DIR / ".env"), str(BACKEND_DIR / ".env")],
        env_file_encoding="utf-8",
        extra="ignore",
    )

    ENVIRONMENT: str = "development"
    DISABLE_BACKGROUND_WORKERS: bool = False
    DATABASE_URL: str = f"sqlite:///{(BACKEND_DIR / 'pagpahiya.db').as_posix()}"
    JWT_SECRET: str = "dev-pagpahiya-secret-key-2027"
    JWT_ALGORITHM: str = "HS256"
    JWT_EXPIRE_MINUTES: int = 480
    DEVICE_HASH_SALT: str = "dev-pagpahiya-device-salt-2027"
    TRUSTED_PROXY_IPS: str = ""
    UPLOAD_DIR: str = str(BACKEND_DIR / "uploads")

    SEED_ADMIN_PASSWORD: str = "Admin@PagPahiya2027!"
    SEED_OFFICER_PASSWORD: str = "Officer@PagPahiya2027!"

    DEFAULT_MAP_LAT: float = 22.7196
    DEFAULT_MAP_LNG: float = 75.8577
    DEFAULT_MAP_ZOOM: int = 14

    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"

    @model_validator(mode="after")
    def _validate_production_secrets(self) -> "Settings":
        if self.ENVIRONMENT.strip().lower() != "development":
            if any(self.JWT_SECRET.startswith(p) for p in INSECURE_SECRET_PREFIXES) or len(self.JWT_SECRET) < 16:
                raise ValueError("JWT_SECRET must be set to a strong non-default secret outside development mode.")
            if any(self.DEVICE_HASH_SALT.startswith(p) for p in INSECURE_SECRET_PREFIXES) or len(self.DEVICE_HASH_SALT) < 12:
                raise ValueError("DEVICE_HASH_SALT must be set to a non-default salt outside development mode.")
        return self

    @property
    def trusted_proxy_ip_list(self) -> List[str]:
        return [ip.strip() for ip in self.TRUSTED_PROXY_IPS.split(",") if ip.strip()]

    @property
    def cors_origin_list(self) -> List[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]

    @property
    def is_sqlite(self) -> bool:
        return self.DATABASE_URL.startswith("sqlite")

    @property
    def upload_path(self) -> Path:
        p = Path(self.UPLOAD_DIR)
        if not p.is_absolute():
            p = BACKEND_DIR / p
        p.mkdir(parents=True, exist_ok=True)
        return p


settings = Settings()
