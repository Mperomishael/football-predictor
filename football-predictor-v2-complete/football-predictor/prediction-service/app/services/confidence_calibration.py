# ============================================================
# CONFIDENCE CALIBRATION SERVICE
# Learns from historical results to recalibrate confidence scores
# If 85% confidence only wins 65% historically → adjust down
# ============================================================

from dataclasses import dataclass
from typing import Optional
import math
import logging

logger = logging.getLogger(__name__)


@dataclass
class CalibrationRecord:
    market: str
    confidence_bucket: int   # e.g. 70, 75, 80, 85, 90
    total: int
    won: int

    @property
    def actual_win_rate(self) -> float:
        return (self.won / self.total) if self.total > 0 else 0.0

    @property
    def calibration_error(self) -> float:
        """Difference between predicted confidence and actual win rate."""
        expected = self.confidence_bucket / 100
        return expected - self.actual_win_rate


@dataclass
class CalibrationResult:
    market: str
    raw_confidence: float
    calibrated_confidence: float
    calibration_factor: float    # multiplier applied
    total_samples: int
    actual_win_rate: float
    is_overconfident: bool
    is_underconfident: bool
    note: str


class ConfidenceCalibrationService:

    # Minimum samples before we trust the calibration
    MIN_SAMPLES = 30

    # Default calibration (no historical data)
    DEFAULT_FACTORS: dict[str, float] = {
        "over15":         1.00,
        "over25":         0.96,
        "btts":           0.94,
        "homeWin":        0.92,
        "awayWin":        0.90,
        "draw":           0.85,
        "doubleChanceHD": 1.00,
        "doubleChanceDA": 0.98,
        "doubleChanceHA": 0.97,
        "dnbHome":        0.96,
        "dnbAway":        0.94,
        "under45":        1.02,
        "homeOver05":     0.98,
        "awayOver05":     0.97,
    }

    def __init__(self, calibration_db: dict[str, list[CalibrationRecord]] | None = None):
        """
        calibration_db: optional dict of market -> list of CalibrationRecord
        (loaded from database in production)
        """
        self.calibration_db = calibration_db or {}

    def calibrate(
        self,
        market: str,
        raw_confidence: float,
    ) -> CalibrationResult:
        """
        Apply historical calibration to a raw confidence score.
        """
        bucket = self._confidence_bucket(raw_confidence)
        records = self.calibration_db.get(market, [])
        matching = next((r for r in records if r.confidence_bucket == bucket), None)

        if matching and matching.total >= self.MIN_SAMPLES:
            actual_wr = matching.actual_win_rate
            expected  = bucket / 100.0

            # Calibration factor: shrink toward actual win rate
            # Uses Platt scaling approximation
            if actual_wr > 0:
                factor = actual_wr / expected
                # Dampen extreme adjustments
                factor = max(0.70, min(1.30, factor))
            else:
                factor = self.DEFAULT_FACTORS.get(market, 1.0)

            calibrated = min(98.0, max(10.0, raw_confidence * factor))
            note = (
                f"Calibrated from {matching.total} samples: "
                f"expected {expected*100:.0f}%, actual {actual_wr*100:.1f}%"
            )
        else:
            factor = self.DEFAULT_FACTORS.get(market, 1.0)
            calibrated = min(98.0, max(10.0, raw_confidence * factor))
            note = "Using default calibration (insufficient historical data)"

        return CalibrationResult(
            market=market,
            raw_confidence=round(raw_confidence, 2),
            calibrated_confidence=round(calibrated, 2),
            calibration_factor=round(factor, 4),
            total_samples=matching.total if matching else 0,
            actual_win_rate=round(matching.actual_win_rate if matching else 0, 3),
            is_overconfident=calibrated < raw_confidence - 5,
            is_underconfident=calibrated > raw_confidence + 5,
            note=note,
        )

    def calibrate_all(self, raw_scores: dict[str, float]) -> dict[str, float]:
        """Calibrate all markets in a prediction dict."""
        return {
            market: self.calibrate(market, score).calibrated_confidence
            for market, score in raw_scores.items()
        }

    @staticmethod
    def _confidence_bucket(confidence: float) -> int:
        """Round confidence to nearest 5% bucket."""
        return round(confidence / 5) * 5

    def compute_calibration_from_history(
        self,
        history: list[dict],  # [{market, confidence, won}, ...]
    ) -> dict[str, list[CalibrationRecord]]:
        """
        Build calibration records from prediction history.
        Called by the background job after results are resolved.
        """
        buckets: dict[tuple[str, int], dict] = {}

        for item in history:
            market = item.get("market", "")
            confidence = item.get("confidence", 50)
            won = item.get("won", False)
            bucket = self._confidence_bucket(confidence)
            key = (market, bucket)

            if key not in buckets:
                buckets[key] = {"total": 0, "won": 0}
            buckets[key]["total"] += 1
            if won:
                buckets[key]["won"] += 1

        result: dict[str, list[CalibrationRecord]] = {}
        for (market, bucket), data in buckets.items():
            if market not in result:
                result[market] = []
            result[market].append(CalibrationRecord(
                market=market,
                confidence_bucket=bucket,
                total=data["total"],
                won=data["won"],
            ))

        return result

    def safety_score_for_market(self, market: str, calibrated_conf: float) -> float:
        """
        Returns a safety score 0-100 combining calibrated confidence
        with inherent market risk.
        """
        market_base_safety = {
            "under45":         95,
            "over15":          85,
            "doubleChanceHD":  80,
            "doubleChanceDA":  75,
            "doubleChanceHA":  72,
            "homeOver05":      78,
            "awayOver05":      75,
            "dnbHome":         70,
            "dnbAway":         68,
            "over25":          65,
            "btts":            60,
            "homeWin":         58,
            "awayWin":         55,
            "draw":            45,
            "over35":          50,
            "handicap":        45,
        }
        base = market_base_safety.get(market, 55)
        # Weight: 60% base safety + 40% calibrated confidence
        return round(base * 0.60 + calibrated_conf * 0.40, 1)
