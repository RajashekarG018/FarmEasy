from fastapi import FastAPI

from app.config import settings


app = FastAPI(title="FarmEasy ML Service")


@app.get("/health")
def health_check():
    return {"status": "ok"}