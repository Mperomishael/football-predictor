# ============================================================
# PREDICTIONS ROUTER
# ============================================================

from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel, Field
from typing import Optional
import logging

from app.services.engine import (
    PredictionEngine, PredictionWeights,
    TeamForm, H2HRecord, TeamSeasonStats,
    InjuryImpact, OddsData,
    build_accumulator,
)
from app.core.config import settings

logger = logging.getLogger(__name__)
router = APIRouter()


# ─── REQUEST MODELS ──────────────────────────────────────────

class TeamFormRequest(BaseModel):
    results: list[str] = Field(..., description="W/D/L for last N matches")
    goals_scored: list[int]
    goals_conceded: list[int]
    home_results: list[str] = []
    away_results: list[str] = []

class H2HRequest(BaseModel):
    total_matches: int
    home_wins: int
    away_wins: int
    draws: int
    home_goals_avg: float
    away_goals_avg: float
    btts_count: int

class TeamStatsRequest(BaseModel):
    goals_scored_home_avg: float
    goals_scored_away_avg: float
    goals_conceded_home_avg: float
    goals_conceded_away_avg: float
    clean_sheets_home: int = 0
    clean_sheets_away: int = 0
    failed_to_score_home: int = 0
    failed_to_score_away: int = 0
    played_home: int = 10
    played_away: int = 10

class InjuryRequest(BaseModel):
    key_players_out: int = 0
    squad_depth_score: float = 0.7

class OddsRequest(BaseModel):
    home_win_odds: Optional[float] = None
    draw_odds: Optional[float] = None
    away_win_odds: Optional[float] = None
    over25_odds: Optional[float] = None
    under25_odds: Optional[float] = None
    btts_yes_odds: Optional[float] = None
    btts_no_odds: Optional[float] = None

class WeightsRequest(BaseModel):
    recent_form: float = 0.25
    h2h: float = 0.15
    home_away: float = 0.20
    goals_trend: float = 0.15
    odds: float = 0.15
    injury: float = 0.05
    streak: float = 0.05

class PredictRequest(BaseModel):
    fixture_id: str
    home_team: str
    away_team: str
    home_form: TeamFormRequest
    away_form: TeamFormRequest
    h2h: H2HRequest
    home_stats: TeamStatsRequest
    away_stats: TeamStatsRequest
    home_injury: InjuryRequest = InjuryRequest()
    away_injury: InjuryRequest = InjuryRequest()
    odds: OddsRequest = OddsRequest()
    weights: Optional[WeightsRequest] = None


class AccumulatorLegRequest(BaseModel):
    fixture_id: str
    home_team: str
    away_team: str
    over15_confidence: float
    over25_confidence: float
    btts_confidence: float
    home_win_confidence: float
    away_win_confidence: float
    draw_confidence: float
    double_chance_hd: float
    double_chance_ha: float
    double_chance_da: float
    dnb_home_confidence: float
    dnb_away_confidence: float
    odds: dict = {}

class BuildAccumulatorRequest(BaseModel):
    predictions: list[AccumulatorLegRequest]
    target_odds: float = Field(..., ge=1.5, le=500)
    risk_level: str = Field(..., pattern="^(SAFE|MODERATE|AGGRESSIVE)$")
    allowed_markets: list[str]
    min_confidence: float = Field(60.0, ge=40.0, le=95.0)
    max_legs: int = Field(8, ge=2, le=20)


class BatchPredictRequest(BaseModel):
    fixtures: list[PredictRequest]


# ─── ROUTES ──────────────────────────────────────────────────

@router.post("/predict")
async def predict_fixture(req: PredictRequest):
    """Generate prediction for a single fixture"""
    try:
        weights = None
        if req.weights:
            weights = PredictionWeights(
                recent_form=req.weights.recent_form,
                h2h=req.weights.h2h,
                home_away=req.weights.home_away,
                goals_trend=req.weights.goals_trend,
                odds=req.weights.odds,
                injury=req.weights.injury,
                streak=req.weights.streak,
            )

        engine = PredictionEngine(weights)

        result = engine.predict(
            home_form=TeamForm(**req.home_form.model_dump()),
            away_form=TeamForm(**req.away_form.model_dump()),
            h2h=H2HRecord(**req.h2h.model_dump()),
            home_stats=TeamSeasonStats(**req.home_stats.model_dump()),
            away_stats=TeamSeasonStats(**req.away_stats.model_dump()),
            home_injury=InjuryImpact(**req.home_injury.model_dump()),
            away_injury=InjuryImpact(**req.away_injury.model_dump()),
            odds=OddsData(**req.odds.model_dump()),
        )

        return {
            "fixture_id": req.fixture_id,
            "home_team": req.home_team,
            "away_team": req.away_team,
            **result.__dict__,
        }

    except Exception as e:
        logger.error(f"Prediction error for {req.fixture_id}: {e}")
        raise HTTPException(status_code=500, detail=f"Prediction failed: {str(e)}")


@router.post("/predict/batch")
async def predict_batch(req: BatchPredictRequest):
    """Generate predictions for multiple fixtures"""
    results = []
    errors = []

    for fixture_req in req.fixtures:
        try:
            weights = None
            if fixture_req.weights:
                weights = PredictionWeights(**fixture_req.weights.model_dump())

            engine = PredictionEngine(weights)
            result = engine.predict(
                home_form=TeamForm(**fixture_req.home_form.model_dump()),
                away_form=TeamForm(**fixture_req.away_form.model_dump()),
                h2h=H2HRecord(**fixture_req.h2h.model_dump()),
                home_stats=TeamSeasonStats(**fixture_req.home_stats.model_dump()),
                away_stats=TeamSeasonStats(**fixture_req.away_stats.model_dump()),
                home_injury=InjuryImpact(**fixture_req.home_injury.model_dump()),
                away_injury=InjuryImpact(**fixture_req.away_injury.model_dump()),
                odds=OddsData(**fixture_req.odds.model_dump()),
            )
            results.append({
                "fixture_id": fixture_req.fixture_id,
                **result.__dict__,
            })
        except Exception as e:
            errors.append({"fixture_id": fixture_req.fixture_id, "error": str(e)})

    return {"results": results, "errors": errors, "total": len(results)}


@router.post("/accumulator/build")
async def build_accumulator_route(req: BuildAccumulatorRequest):
    """Build smart accumulator from prediction list"""
    try:
        predictions_dicts = [p.model_dump() for p in req.predictions]
        legs = build_accumulator(
            predictions=predictions_dicts,
            target_odds=req.target_odds,
            risk_level=req.risk_level,
            allowed_markets=req.allowed_markets,
            min_confidence=req.min_confidence,
            max_legs=req.max_legs,
        )

        combined_odds = 1.0
        for leg in legs:
            combined_odds *= leg.odds

        return {
            "legs": [l.__dict__ for l in legs],
            "combined_odds": round(combined_odds, 3),
            "legs_count": len(legs),
            "target_reached": combined_odds >= req.target_odds,
        }

    except Exception as e:
        logger.error(f"Accumulator build error: {e}")
        raise HTTPException(status_code=500, detail=str(e))
