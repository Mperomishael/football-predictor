# ============================================================
# ENGINE MODES + DIVERSIFIED SLIP GENERATOR
# SAFE / BALANCED / AGGRESSIVE engines with anti-duplication
# ============================================================

from dataclasses import dataclass, field
from typing import Optional
import random
import math
import logging

from app.services.correlation_detector import (
    CorrelationDetector, SlipCandidate, diversity_score, slip_set_diversity
)
from app.services.confidence_calibration import ConfidenceCalibrationService
from app.services.league_reliability import LeagueReliabilityService

logger = logging.getLogger(__name__)


# ─── ENGINE CONFIGS ──────────────────────────────────────────

@dataclass
class EngineConfig:
    mode: str
    allowed_markets: list[str]
    min_confidence: float
    max_legs: int
    min_league_reliability: float
    max_correlation_risk: float
    min_safety_score: float
    allow_same_league: bool
    max_same_fixture: int        # max picks from one fixture in a slip

SAFE_ENGINE = EngineConfig(
    mode="SAFE",
    allowed_markets=["over15", "under45", "doubleChanceHD", "doubleChanceDA", "homeOver05", "awayOver05"],
    min_confidence=78.0,
    max_legs=5,
    min_league_reliability=65.0,
    max_correlation_risk=0.30,
    min_safety_score=75.0,
    allow_same_league=False,      # diversify across leagues
    max_same_fixture=1,
)

BALANCED_ENGINE = EngineConfig(
    mode="BALANCED",
    allowed_markets=["over15", "over25", "under45", "doubleChanceHD", "doubleChanceDA",
                     "dnbHome", "dnbAway", "homeOver05", "awayOver05"],
    min_confidence=65.0,
    max_legs=7,
    min_league_reliability=58.0,
    max_correlation_risk=0.45,
    min_safety_score=62.0,
    allow_same_league=True,
    max_same_fixture=1,
)

AGGRESSIVE_ENGINE = EngineConfig(
    mode="AGGRESSIVE",
    allowed_markets=["over15", "over25", "over35", "btts", "homeWin", "awayWin",
                     "doubleChanceHD", "doubleChanceDA", "dnbHome", "dnbAway",
                     "under45", "homeOver05", "awayOver05"],
    min_confidence=55.0,
    max_legs=10,
    min_league_reliability=48.0,
    max_correlation_risk=0.60,
    min_safety_score=50.0,
    allow_same_league=True,
    max_same_fixture=1,
)

ENGINE_MAP = {
    "SAFE": SAFE_ENGINE,
    "BALANCED": BALANCED_ENGINE,
    "AGGRESSIVE": AGGRESSIVE_ENGINE,
}

# ─── SAFETY VALIDATOR ────────────────────────────────────────

class SafetyValidator:
    """Validates requests and warns about impossible combinations."""

    SAFE_MAX_ODDS     = 15.0
    BALANCED_MAX_ODDS = 50.0
    AGGRESSIVE_MAX_ODDS = 200.0

    def validate(
        self,
        target_odds: float,
        engine_mode: str,
        num_slips: int,
        allowed_markets: list[str],
    ) -> dict:
        warnings = []
        is_valid = True
        recommended_odds = None

        max_odds = {
            "SAFE": self.SAFE_MAX_ODDS,
            "BALANCED": self.BALANCED_MAX_ODDS,
            "AGGRESSIVE": self.AGGRESSIVE_MAX_ODDS,
        }.get(engine_mode, 15.0)

        if target_odds > max_odds:
            is_valid = False
            recommended = max_odds * 0.7
            warnings.append(
                f"🚫 Target odds of {target_odds:.2f}x are unrealistic for {engine_mode} mode. "
                f"Maximum recommended: {max_odds:.1f}x. "
                f"Suggested: {recommended:.1f}x"
            )
            recommended_odds = recommended

        if engine_mode == "SAFE":
            risky = [m for m in allowed_markets if m in ("btts", "homeWin", "awayWin", "draw", "handicap", "over35")]
            if risky:
                warnings.append(
                    f"⚠️ Safe mode excludes high-risk markets: {', '.join(risky)}. "
                    "These will be filtered out automatically."
                )

        if num_slips > 20:
            warnings.append(
                f"⚠️ Requesting {num_slips} slips. "
                "Diversification quality decreases beyond 15 slips."
            )

        if target_odds < 1.20:
            warnings.append("⚠️ Target odds below 1.20 offer very low value. Consider 1.5+.")

        return {
            "is_valid": is_valid,
            "warnings": warnings,
            "recommended_odds": recommended_odds,
        }


# ─── DIVERSIFIED SLIP GENERATOR ──────────────────────────────

@dataclass
class GeneratedSlip:
    slip_index: int
    legs: list[SlipCandidate]
    combined_odds: float
    target_reached: bool
    safety_score: float
    diversity_score: float     # vs other slips in the session
    correlation_risk: float
    engine_mode: str
    warnings: list[str]


class DiversifiedSlipGenerator:

    def __init__(self):
        self.detector      = CorrelationDetector()
        self.calibrator    = ConfidenceCalibrationService()
        self.reliability   = LeagueReliabilityService()

    def generate_slips(
        self,
        predictions: list[dict],
        target_odds: float,
        engine_mode: str,
        num_slips: int,
        allowed_markets: list[str],
        excluded_leagues: list[str] = None,
        min_confidence: float | None = None,
        max_legs: int | None = None,
    ) -> list[GeneratedSlip]:
        """
        Generate N diversified slips with anti-duplication logic.
        """
        config = ENGINE_MAP.get(engine_mode, SAFE_ENGINE)
        excluded_leagues = excluded_leagues or []

        effective_min_conf = min_confidence or config.min_confidence
        effective_max_legs = max_legs or config.max_legs

        # Filter allowed markets to engine's allowed list
        if allowed_markets:
            markets = [m for m in allowed_markets if m in config.allowed_markets]
            if not markets:
                markets = config.allowed_markets  # fallback to engine defaults
        else:
            markets = config.allowed_markets

        # Build candidate pool
        all_candidates = self._build_candidate_pool(
            predictions=predictions,
            markets=markets,
            config=config,
            excluded_leagues=excluded_leagues,
            min_confidence=effective_min_conf,
        )

        if not all_candidates:
            logger.warning("No candidates found for slip generation")
            return []

        # Sort by calibrated confidence desc, then safety desc
        all_candidates.sort(
            key=lambda c: (c.confidence, -self.detector.compute_item_risk(c, [])),
            reverse=True
        )

        generated: list[GeneratedSlip] = []
        used_combinations: set[frozenset] = set()

        attempts = 0
        max_attempts = num_slips * 8

        while len(generated) < num_slips and attempts < max_attempts:
            attempts += 1

            # Shuffle top candidates slightly to create variety
            pool = all_candidates[:min(len(all_candidates), 40)]
            random.shuffle(pool)
            pool = sorted(pool, key=lambda c: c.confidence + random.uniform(-8, 8), reverse=True)

            slip = self._build_one_slip(
                pool=pool,
                target_odds=target_odds,
                config=config,
                max_legs=effective_max_legs,
                used_combinations=used_combinations,
            )

            if not slip:
                continue

            # Compute diversity vs already generated slips
            existing_legs = [s.legs for s in generated]
            div_score = (
                min(diversity_score(slip, ex) for ex in existing_legs)
                if existing_legs else 1.0
            )

            # Reject if too similar to an existing slip (> 50% overlap)
            if div_score < 0.45 and len(generated) > 0:
                continue

            # Correlation check
            correlation_result = self.detector.analyse_slip(slip)

            combined_odds = math.prod(c.odds for c in slip)
            safety = sum(c.confidence for c in slip) / len(slip) if slip else 0.0

            generated.append(GeneratedSlip(
                slip_index=len(generated) + 1,
                legs=slip,
                combined_odds=round(combined_odds, 3),
                target_reached=combined_odds >= target_odds,
                safety_score=round(safety, 1),
                diversity_score=round(div_score, 3),
                correlation_risk=round(correlation_result.risk_score, 3),
                engine_mode=engine_mode,
                warnings=correlation_result.warnings,
            ))

            # Register combo fingerprint
            combo = frozenset((c.fixture_id, c.market) for c in slip)
            used_combinations.add(combo)

        return generated

    def _build_candidate_pool(
        self,
        predictions: list[dict],
        markets: list[str],
        config: EngineConfig,
        excluded_leagues: list[str],
        min_confidence: float,
    ) -> list[SlipCandidate]:
        candidates = []

        for pred in predictions:
            league_id = pred.get("league_external_id", 0)

            # Skip excluded leagues
            if str(league_id) in excluded_leagues:
                continue

            # Skip low-reliability leagues for safe mode
            if not self.reliability.is_safe_for_engine(league_id, config.mode, "over15"):
                continue

            for market in markets:
                conf = self._get_confidence(pred, market)
                odds = self._get_odds(pred, market)

                if conf is None or conf < min_confidence:
                    continue
                if odds is None or odds < 1.05 or odds > 15.0:
                    continue

                # Apply calibration
                calibrated = self.calibrator.calibrate(market, conf).calibrated_confidence
                if calibrated < config.min_confidence:
                    continue

                safety = self.calibrator.safety_score_for_market(market, calibrated)
                if safety < config.min_safety_score:
                    continue

                candidates.append(SlipCandidate(
                    fixture_id=pred["fixture_id"],
                    home_team=pred.get("home_team", "Home"),
                    away_team=pred.get("away_team", "Away"),
                    competition_id=str(league_id),
                    market=market,
                    selection=self._get_selection(pred, market),
                    odds=round(odds, 2),
                    confidence=round(calibrated, 1),
                ))

        return candidates

    def _build_one_slip(
        self,
        pool: list[SlipCandidate],
        target_odds: float,
        config: EngineConfig,
        max_legs: int,
        used_combinations: set[frozenset],
    ) -> list[SlipCandidate] | None:
        selected: list[SlipCandidate] = []
        used_fixtures: set[str] = set()
        used_leagues: set[str] = set()
        combined_odds = 1.0

        for candidate in pool:
            if len(selected) >= max_legs:
                break

            # No duplicate fixtures
            if candidate.fixture_id in used_fixtures:
                continue

            # League diversity (safe mode)
            if not config.allow_same_league and candidate.competition_id in used_leagues:
                continue

            # Correlation check against already selected
            risk = self.detector.compute_item_risk(candidate, selected)
            if risk > config.max_correlation_risk:
                continue

            selected.append(candidate)
            used_fixtures.add(candidate.fixture_id)
            used_leagues.add(candidate.competition_id)
            combined_odds *= candidate.odds

            if combined_odds >= target_odds:
                break

        if len(selected) < 2:
            return None

        # Check if this is a duplicate combination
        combo = frozenset((c.fixture_id, c.market) for c in selected)
        if combo in used_combinations:
            return None

        return selected

    # ─── HELPERS ─────────────────────────────────────────────

    def _get_confidence(self, pred: dict, market: str) -> float | None:
        mapping = {
            "over15":         "over15_confidence",
            "over25":         "over25_confidence",
            "over35":         "over35_confidence",
            "under45":        "under45_confidence",
            "btts":           "btts_confidence",
            "homeWin":        "home_win_confidence",
            "awayWin":        "away_win_confidence",
            "draw":           "draw_confidence",
            "doubleChanceHD": "double_chance_hd",
            "doubleChanceDA": "double_chance_da",
            "doubleChanceHA": "double_chance_ha",
            "dnbHome":        "dnb_home_confidence",
            "dnbAway":        "dnb_away_confidence",
            "homeOver05":     "home_over05_conf",
            "awayOver05":     "away_over05_conf",
        }
        key = mapping.get(market)
        return pred.get(key) if key else None

    def _get_odds(self, pred: dict, market: str) -> float | None:
        odds = pred.get("odds", {})
        mapping = {
            "over15":         "over15",
            "over25":         "over25",
            "under45":        "under45",
            "btts":           "btts_yes",
            "homeWin":        "home_win",
            "awayWin":        "away_win",
            "draw":           "draw",
            "doubleChanceHD": "dc_home",
            "doubleChanceDA": "dc_away",
            "doubleChanceHA": "dc_ha",
            "dnbHome":        "dnb_home",
            "dnbAway":        "dnb_away",
            "homeOver05":     "home_win",   # proxy
            "awayOver05":     "away_win",
        }
        key = mapping.get(market)
        return odds.get(key) if key else None

    def _get_selection(self, pred: dict, market: str) -> str:
        labels = {
            "over15":         "Over 1.5 Goals",
            "over25":         "Over 2.5 Goals",
            "over35":         "Over 3.5 Goals",
            "under45":        "Under 4.5 Goals",
            "btts":           "Both Teams Score",
            "homeWin":        pred.get("home_team", "Home") + " Win",
            "awayWin":        pred.get("away_team", "Away") + " Win",
            "draw":           "Draw",
            "doubleChanceHD": pred.get("home_team", "Home") + " or Draw",
            "doubleChanceDA": "Draw or " + pred.get("away_team", "Away"),
            "doubleChanceHA": pred.get("home_team", "Home") + " or " + pred.get("away_team", "Away"),
            "dnbHome":        pred.get("home_team", "Home") + " (DNB)",
            "dnbAway":        pred.get("away_team", "Away") + " (DNB)",
            "homeOver05":     pred.get("home_team", "Home") + " Over 0.5 Goals",
            "awayOver05":     pred.get("away_team", "Away") + " Over 0.5 Goals",
        }
        return labels.get(market, market)
