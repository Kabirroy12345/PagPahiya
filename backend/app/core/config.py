from pathlib import Path
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


ROOT_DIR = Path(__file__).resolve().parents[3]
BACKEND_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=[str(ROOT_DIR / ".env"), str(BACKEND_DIR / ".env")],
        env_file_encoding="utf-8",
        extra="ignore",
    )

    DATABASE_URL: str = f"sqlite:///{(BACKEND_DIR / 'pagpahiya.db').as_posix()}"
    JWT_SECRET: str = "dev-pagpahiya-secret-key-2027"
    JWT_ALGORITHM: str = "HS256"
    JWT_EXPIRE_MINUTES: int = 480
    DEVICE_HASH_SALT: str = "dev-pagpahiya-device-salt-2027"
    UPLOAD_DIR: str = str(BACKEND_DIR / "uploads")

    SEED_ADMIN_PASSWORD: str = "Admin@PagPahiya2027!"
    SEED_OFFICER_PASSWORD: str = "Officer@PagPahiya2027!"

    DEFAULT_MAP_LAT: float = 22.7196
    DEFAULT_MAP_LNG: float = 75.8577
    DEFAULT_MAP_ZOOM: int = 14

    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"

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
