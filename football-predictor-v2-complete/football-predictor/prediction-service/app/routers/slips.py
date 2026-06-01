# ============================================================
# SLIPS ROUTER — Diversified slip generation
# ============================================================

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from typing import Optional
import logging

from app.services.safe_engine import DiversifiedSlipGenerator, SafetyValidator, ENGINE_MAP
from app.services.correlation_detector import SlipCandidate
from app.services.reasoning import ReasoningEngine, ReasoningContext

logger = logging.getLogger(__name__)
router = APIRouter()
generator = DiversifiedSlipGenerator()
validator = SafetyValidator()
reasoner  = ReasoningEngine()


# ─── REQUEST MODELS ──────────────────────────────────────────

class PredictionPayload(BaseModel):
    fixture_id: str
    home_team: str
    away_team: str
    league_external_id: int = 0
    league_name: str = ""
    over15_confidence: float = 0
    over25_confidence: float = 0
    over35_confidence: float = 0
    under45_confidence: float = 80
    btts_confidence: float = 0
    home_win_confidence: float = 0
    away_win_confidence: float = 0
    draw_confidence: float = 0
    double_chance_hd: float = 0
    double_chance_da: float = 0
    double_chance_ha: float = 0
    dnb_home_confidence: float = 0
    dnb_away_confidence: float = 0
    home_over05_conf: float = 0
    away_over05_conf: float = 0
    odds: dict = {}
    reasoning: dict = {}


class GenerateSlipsRequest(BaseModel):
    predictions: list[PredictionPayload]
    target_odds: float = Field(..., ge=1.10, le=500)
    engine_mode: str = Field("SAFE", pattern="^(SAFE|BALANCED|AGGRESSIVE)$")
    num_slips: int = Field(5, ge=1, le=25)
    allowed_markets: list[str] = []
    excluded_leagues: list[str] = []
    min_confidence: Optional[float] = Field(None, ge=40, le=98)
    max_legs: Optional[int] = Field(None, ge=2, le=15)


class ReasoningRequest(BaseModel):
    home_team: str
    away_team: str
    home_results: list[str] = []
    away_results: list[str] = []
    home_goals_scored: list[int] = []
    away_goals_scored: list[int] = []
    home_goals_conceded: list[int] = []
    away_goals_conceded: list[int] = []
    h2h_home_wins: int = 0
    h2h_away_wins: int = 0
    h2h_draws: int = 0
    h2h_total: int = 0
    h2h_btts_count: int = 0
    home_avg_goals_home: float = 1.4
    home_avg_conceded_home: float = 1.2
    away_avg_goals_away: float = 1.1
    away_avg_conceded_away: float = 1.5
    league_over15_rate: float = 0.82
    league_over25_rate: float = 0.55
    league_btts_rate: float = 0.50
    league_name: str = "Unknown League"
    home_injuries: int = 0
    away_injuries: int = 0
    home_rank: Optional[int] = None
    away_rank: Optional[int] = None
    home_clean_sheets_home: int = 3
    away_clean_sheets_away: int = 2


# ─── ROUTES ──────────────────────────────────────────────────

@router.post("/slips/generate")
async def generate_slips(req: GenerateSlipsRequest):
    """
    Generate N diversified betting slips with anti-duplication,
    correlation detection, and safety validation.
    """
    # Safety validation
    validation = validator.validate(
        target_odds=req.target_odds,
        engine_mode=req.engine_mode,
        num_slips=req.num_slips,
        allowed_markets=req.allowed_markets,
    )

    if not validation["is_valid"]:
        return {
            "slips": [],
            "validation": validation,
            "error": validation["warnings"][0] if validation["warnings"] else "Invalid request",
        }

    try:
        preds = [p.model_dump() for p in req.predictions]
        slips = generator.generate_slips(
            predictions=preds,
            target_odds=req.target_odds,
            engine_mode=req.engine_mode,
            num_slips=req.num_slips,
            allowed_markets=req.allowed_markets,
            excluded_leagues=req.excluded_leagues,
            min_confidence=req.min_confidence,
            max_legs=req.max_legs,
        )

        formatted = []
        for slip in slips:
            formatted.append({
                "slip_index": slip.slip_index,
                "combined_odds": slip.combined_odds,
                "target_reached": slip.target_reached,
                "safety_score": slip.safety_score,
                "diversity_score": slip.diversity_score,
                "correlation_risk": slip.correlation_risk,
                "engine_mode": slip.engine_mode,
                "warnings": slip.warnings,
                "legs": [
                    {
                        "fixture_id": leg.fixture_id,
                        "home_team": leg.home_team,
                        "away_team": leg.away_team,
                        "competition_id": leg.competition_id,
                        "market": leg.market,
                        "selection": leg.selection,
                        "odds": leg.odds,
                        "confidence": leg.confidence,
                    }
                    for leg in slip.legs
                ],
            })

        # Compute session-level diversity
        from app.services.correlation_detector import slip_set_diversity
        all_legs = [s.legs for s in slips]
        session_diversity = slip_set_diversity(all_legs) if len(all_legs) > 1 else 1.0

        return {
            "slips": formatted,
            "total_generated": len(formatted),
            "target_odds": req.target_odds,
            "engine_mode": req.engine_mode,
            "session_diversity_score": round(session_diversity, 3),
            "validation": validation,
        }

    except Exception as e:
        logger.error(f"Slip generation error: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/reasoning/generate")
async def generate_reasoning(req: ReasoningRequest):
    """Generate human-readable prediction reasoning."""
    try:
        ctx = ReasoningContext(**req.model_dump())
        output = reasoner.generate(ctx)
        return {
            "over15_reasons":       output.over15_reasons,
            "over25_reasons":       output.over25_reasons,
            "btts_reasons":         output.btts_reasons,
            "home_win_reasons":     output.home_win_reasons,
            "away_win_reasons":     output.away_win_reasons,
            "draw_reasons":         output.draw_reasons,
            "double_chance_reasons":output.double_chance_reasons,
            "under45_reasons":      output.under45_reasons,
            "top_insights":         output.top_insights,
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/engine/config/{mode}")
async def get_engine_config(mode: str):
    """Return engine configuration for a given mode."""
    if mode not in ENGINE_MAP:
        raise HTTPException(status_code=404, detail=f"Engine mode {mode} not found")
    cfg = ENGINE_MAP[mode]
    return {
        "mode": cfg.mode,
        "allowed_markets": cfg.allowed_markets,
        "min_confidence": cfg.min_confidence,
        "max_legs": cfg.max_legs,
        "min_league_reliability": cfg.min_league_reliability,
        "max_correlation_risk": cfg.max_correlation_risk,
        "min_safety_score": cfg.min_safety_score,
    }
