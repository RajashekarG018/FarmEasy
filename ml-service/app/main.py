from fastapi import FastAPI
from app.config import settings
from app.api import predict

app = FastAPI(title="FarmEasy ML Service")

app.include_router(predict.router)

@app.get("/health")
def health_check():
    return {"status": "ok"}