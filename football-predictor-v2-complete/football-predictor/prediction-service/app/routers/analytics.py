# ============================================================
# ANALYTICS ROUTER — Market win rates, league reliability, ROI
# ============================================================

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Optional
import logging

from app.services.league_reliability import LeagueReliabilityService, LEAGUE_BASELINES
from app.services.confidence_calibration import ConfidenceCalibrationService

logger = logging.getLogger(__name__)
router = APIRouter()
reliability_svc  = LeagueReliabilityService()
calibration_svc  = ConfidenceCalibrationService()


class HistoryPayload(BaseModel):
    history: list[dict]   # [{market, confidence, won, odds, league_id}, ...]


@router.post("/analytics/calibrate")
async def compute_calibration(payload: HistoryPayload):
    """Compute confidence calibration from prediction history."""
    calibration = calibration_svc.compute_calibration_from_history(payload.history)
    result = {}
    for market, records in calibration.items():
        result[market] = [
            {
                "bucket": r.confidence_bucket,
                "total": r.total,
                "won": r.won,
                "actual_win_rate": round(r.actual_win_rate * 100, 1),
                "calibration_error": round(r.calibration_error * 100, 1),
            }
            for r in sorted(records, key=lambda x: x.confidence_bucket)
        ]
    return {"calibration": result}


@router.get("/analytics/leagues")
async def get_league_reliability():
    """Return reliability scores for all known leagues."""
    scores = reliability_svc.score_all_known()
    return {
        "leagues": [
            {
                "external_id": ext_id,
                "name": LEAGUE_BASELINES[ext_id]["name"],
                "reliability_score": s.reliability_score,
                "predictability_score": s.predictability_score,
                "tier": s.tier,
                "avg_goals": s.avg_goals,
                "over15_rate": round(s.over15_rate * 100, 1),
                "over25_rate": round(s.over25_rate * 100, 1),
                "btts_rate": round(s.btts_rate * 100, 1),
                "upset_frequency": round(s.upset_frequency * 100, 1),
                "variance_score": round(s.variance_score * 100, 1),
                "safe_markets": s.safe_markets,
                "avoid_markets": s.avoid_markets,
            }
            for ext_id, s in sorted(scores.items(), key=lambda x: -x[1].reliability_score)
        ]
    }


@router.post("/analytics/market-performance")
async def analyse_market_performance(payload: HistoryPayload):
    """Analyse win rate and ROI per market from prediction history."""
    from collections import defaultdict

    stats: dict[str, dict] = defaultdict(lambda: {
        "total": 0, "won": 0, "total_odds": 0.0,
        "total_stake": 0.0, "total_return": 0.0,
    })

    for item in payload.history:
        market = item.get("market", "unknown")
        won    = item.get("won", False)
        odds   = item.get("odds", 1.0)
        stake  = item.get("stake", 1.0)

        stats[market]["total"] += 1
        stats[market]["total_odds"] += odds
        stats[market]["total_stake"] += stake
        if won:
            stats[market]["won"] += 1
            stats[market]["total_return"] += odds * stake

    result = []
    for market, s in stats.items():
        win_rate = (s["won"] / s["total"]) if s["total"] > 0 else 0
        avg_odds = s["total_odds"] / s["total"] if s["total"] > 0 else 0
        roi = ((s["total_return"] - s["total_stake"]) / s["total_stake"] * 100) if s["total_stake"] > 0 else 0

        result.append({
            "market": market,
            "total": s["total"],
            "won": s["won"],
            "win_rate": round(win_rate * 100, 1),
            "avg_odds": round(avg_odds, 2),
            "roi": round(roi, 1),
        })

    result.sort(key=lambda x: -x["win_rate"])
    return {"markets": result}
