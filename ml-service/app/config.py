from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    app_env: str = "development"
    app_host: str = "127.0.0.1"
    app_port: int = 8000
    log_level: str = "info"
    
    # Security and limits
    max_upload_size: int = 10 * 1024 * 1024  # 10 MB in bytes
    require_auth: bool = True
    supabase_jwt_secret: str = ""


settings = Settings()
