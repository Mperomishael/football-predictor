# app/core/config.py
from pydantic_settings import BaseSettings
from typing import List

class Settings(BaseSettings):
    ENVIRONMENT: str = "development"
    ALLOWED_ORIGINS: List[str] = ["http://localhost:3000"]
    SERVICE_SECRET: str = "change-me-in-production"

    class Config:
        env_file = ".env"

settings = Settings()
