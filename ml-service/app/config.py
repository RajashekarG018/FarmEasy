from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    # Loads ml-service/.env when the service is started from the ml-service
    # folder (uvicorn app.main:app). Unknown keys are ignored.
    model_config = SettingsConfigDict(
        env_file=".env", env_file_encoding="utf-8", extra="ignore"
    )

    app_env: str = "development"
    log_level: str = "info"

    # Security and limits
    max_upload_size: int = 10 * 1024 * 1024  # 10 MB in bytes
    rate_limit_per_minute: int = 90

    # Supabase CONTENT database (diseases / symptom questions / rules / tips).
    # Read-only via the public anon key. The app has no accounts, so the
    # backend only ever *reads* published content here — never write to it.
    supabase_url: str = ""
    supabase_anon_key: str = ""

    # How long symptom questions/rules fetched from Supabase are cached (s)
    symptom_content_cache_ttl: int = 300


settings = Settings()
