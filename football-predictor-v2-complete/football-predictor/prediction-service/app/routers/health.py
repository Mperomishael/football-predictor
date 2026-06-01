from fastapi import APIRouter
import time

router = APIRouter()
START_TIME = time.time()

@router.get("/health")
async def health():
    return {
        "status": "ok",
        "uptime_seconds": round(time.time() - START_TIME, 1),
        "service": "footiq-prediction-engine",
        "version": "2.0.0",
    }
