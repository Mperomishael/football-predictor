# ============================================================
# FOOTBALL PREDICTOR v2 — FASTAPI PREDICTION MICROSERVICE
# ============================================================

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from contextlib import asynccontextmanager
import logging

from app.routers import predictions, health, slips, analytics
from app.core.config import settings

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(name)s — %(message)s")
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("🚀 FootIQ Prediction Service v2 starting")
    yield
    logger.info("🛑 Shutting down")


app = FastAPI(
    title="FootIQ Prediction Engine v2",
    description="Statistical prediction with correlation detection, safe engines & adaptive calibration",
    version="2.0.0",
    lifespan=lifespan,
    docs_url="/docs" if settings.ENVIRONMENT != "production" else None,
)

app.add_middleware(CORSMiddleware, allow_origins=settings.ALLOWED_ORIGINS,
    allow_credentials=True, allow_methods=["GET", "POST"], allow_headers=["*"])
app.add_middleware(GZipMiddleware, minimum_size=1000)

app.include_router(predictions.router, prefix="/api/v1", tags=["predictions"])
app.include_router(slips.router,       prefix="/api/v1", tags=["slips"])
app.include_router(analytics.router,   prefix="/api/v1", tags=["analytics"])
app.include_router(health.router,      prefix="/api/v1", tags=["health"])
