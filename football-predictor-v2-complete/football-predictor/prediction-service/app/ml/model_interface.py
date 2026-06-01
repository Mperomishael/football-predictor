# ============================================================
# ML MODEL INTERFACE — Future-Ready Architecture
# Plug in XGBoost, LightGBM, or any sklearn-compatible model
# ============================================================
# Current state: statistical engine only
# This file defines the interface so ML models can be
# swapped in without changing any downstream code.
# ============================================================

from dataclasses import dataclass
from typing import Optional, Protocol
import logging

logger = logging.getLogger(__name__)


# ─── FEATURE VECTOR ──────────────────────────────────────────

@dataclass
class MatchFeatures:
    """
    Standardized feature vector for ML models.
    All values normalized to 0-1 range where applicable.
    """
    # Form features
    home_form_score: float          # 0-1
    away_form_score: float          # 0-1
    home_streak: float              # -1 to 1 (loss/win streak)
    away_streak: float

    # H2H
    h2h_home_win_rate: float        # 0-1
    h2h_avg_goals: float            # normalized by dividing by 6
    h2h_btts_rate: float

    # Season stats
    home_goals_scored_home: float   # per game
    home_goals_conceded_home: float
    away_goals_scored_away: float
    away_goals_conceded_away: float
    home_clean_sheet_rate: float    # 0-1
    away_clean_sheet_rate: float

    # xG from Poisson model
    home_xg: float
    away_xg: float
    total_xg: float

    # Market implied probabilities (from odds)
    implied_home_prob: float        # 0-1
    implied_draw_prob: float
    implied_away_prob: float
    implied_over25_prob: float
    implied_btts_prob: float

    # League features
    league_reliability: float       # 0-1
    league_over25_rate: float       # 0-1
    league_btts_rate: float
    league_avg_goals: float

    # Injury impact
    home_injury_score: float        # 0=no injuries, 1=many injuries
    away_injury_score: float

    # Target variables (for training, None for inference)
    target_over15: Optional[bool] = None
    target_over25: Optional[bool] = None
    target_btts: Optional[bool] = None
    target_home_win: Optional[bool] = None
    target_away_win: Optional[bool] = None
    target_draw: Optional[bool] = None


# ─── MODEL PROTOCOL ──────────────────────────────────────────

class PredictionModel(Protocol):
    """Interface that any ML model must implement."""

    def predict_proba(self, features: list[MatchFeatures]) -> list[dict[str, float]]:
        """
        Returns list of {market: probability} dicts.
        e.g. [{"over15": 0.82, "over25": 0.61, "btts": 0.54, ...}]
        """
        ...

    def train(self, features: list[MatchFeatures]) -> None:
        """Train/retrain the model on historical data."""
        ...

    def save(self, path: str) -> None:
        ...

    def load(self, path: str) -> None:
        ...


# ─── STATISTICAL ENGINE ADAPTER ──────────────────────────────
# Wraps the existing statistical engine to implement the protocol

class StatisticalEngineAdapter:
    """
    Adapts the existing weighted statistical engine to the
    PredictionModel interface. Used until ML model is ready.
    """

    def __init__(self):
        from app.services.engine import PredictionEngine
        from app.services.confidence_calibration import ConfidenceCalibrationService
        self.engine = PredictionEngine()
        self.calibrator = ConfidenceCalibrationService()

    def predict_proba(self, features: list[MatchFeatures]) -> list[dict[str, float]]:
        results = []
        for f in features:
            # Map features back to engine format
            from app.services.engine import (
                TeamForm, H2HRecord, TeamSeasonStats,
                InjuryImpact, OddsData
            )

            home_form = TeamForm(
                results=[],
                goals_scored=[],
                goals_conceded=[],
                home_results=[],
                away_results=[],
            )
            away_form = TeamForm(
                results=[],
                goals_scored=[],
                goals_conceded=[],
                home_results=[],
                away_results=[],
            )

            h2h = H2HRecord(
                total_matches=10,
                home_wins=int(f.h2h_home_win_rate * 10),
                away_wins=int((1 - f.h2h_home_win_rate) * 7),
                draws=3,
                home_goals_avg=f.h2h_avg_goals * 3,
                away_goals_avg=f.h2h_avg_goals * 2,
                btts_count=int(f.h2h_btts_rate * 10),
            )

            home_stats = TeamSeasonStats(
                goals_scored_home_avg=f.home_goals_scored_home,
                goals_scored_away_avg=f.home_goals_scored_home * 0.8,
                goals_conceded_home_avg=f.home_goals_conceded_home,
                goals_conceded_away_avg=f.home_goals_conceded_home * 1.2,
                clean_sheets_home=int(f.home_clean_sheet_rate * 10),
                clean_sheets_away=int(f.home_clean_sheet_rate * 7),
                failed_to_score_home=2,
                failed_to_score_away=3,
                played_home=15,
                played_away=15,
            )

            away_stats = TeamSeasonStats(
                goals_scored_home_avg=f.away_goals_scored_away * 1.1,
                goals_scored_away_avg=f.away_goals_scored_away,
                goals_conceded_home_avg=f.away_goals_conceded_away * 0.85,
                goals_conceded_away_avg=f.away_goals_conceded_away,
                clean_sheets_home=int(f.away_clean_sheet_rate * 8),
                clean_sheets_away=int(f.away_clean_sheet_rate * 10),
                failed_to_score_home=2,
                failed_to_score_away=3,
                played_home=15,
                played_away=15,
            )

            home_inj = InjuryImpact(
                key_players_out=round(f.home_injury_score * 4),
                squad_depth_score=1 - f.home_injury_score * 0.5,
            )

            away_inj = InjuryImpact(
                key_players_out=round(f.away_injury_score * 4),
                squad_depth_score=1 - f.away_injury_score * 0.5,
            )

            odds = OddsData(
                home_win_odds=1 / f.implied_home_prob if f.implied_home_prob > 0 else None,
                draw_odds=1 / f.implied_draw_prob if f.implied_draw_prob > 0 else None,
                away_win_odds=1 / f.implied_away_prob if f.implied_away_prob > 0 else None,
                over25_odds=1 / f.implied_over25_prob if f.implied_over25_prob > 0 else None,
                btts_yes_odds=1 / f.implied_btts_prob if f.implied_btts_prob > 0 else None,
            )

            result = self.engine.predict(
                home_form=home_form,
                away_form=away_form,
                h2h=h2h,
                home_stats=home_stats,
                away_stats=away_stats,
                home_injury=home_inj,
                away_injury=away_inj,
                odds=odds,
            )

            results.append({
                "over15":  result.over15_confidence / 100,
                "over25":  result.over25_confidence / 100,
                "btts":    result.btts_confidence / 100,
                "homeWin": result.home_win_confidence / 100,
                "awayWin": result.away_win_confidence / 100,
                "draw":    result.draw_confidence / 100,
                "under45": result.over15_confidence / 100 * 0.95,  # proxy
            })

        return results

    def train(self, features: list[MatchFeatures]) -> None:
        logger.info("Statistical engine doesn't require training — using configurable weights")

    def save(self, path: str) -> None:
        pass

    def load(self, path: str) -> None:
        pass


# ─── FUTURE ML STUBS ─────────────────────────────────────────
# Uncomment and implement when ready to integrate ML models

# class XGBoostModel:
#     """
#     XGBoost-based multi-output classifier.
#     One model per market for independent calibration.
#     """
#     def __init__(self):
#         import xgboost as xgb
#         self.models: dict[str, xgb.XGBClassifier] = {}
#         self.markets = ["over15", "over25", "btts", "homeWin", "awayWin", "draw"]
#
#     def predict_proba(self, features: list[MatchFeatures]) -> list[dict[str, float]]:
#         feature_matrix = self._to_matrix(features)
#         results = []
#         for i in range(len(features)):
#             row = {}
#             for market in self.markets:
#                 if market in self.models:
#                     prob = self.models[market].predict_proba(feature_matrix[i:i+1])[0][1]
#                     row[market] = float(prob)
#             results.append(row)
#         return results
#
#     def train(self, features: list[MatchFeatures]) -> None:
#         import xgboost as xgb
#         import numpy as np
#         X = self._to_matrix(features)
#         for market, target_attr in [
#             ("over15", "target_over15"),
#             ("over25", "target_over25"),
#             ...
#         ]:
#             y = np.array([getattr(f, target_attr) for f in features], dtype=int)
#             mask = y >= 0
#             model = xgb.XGBClassifier(n_estimators=200, max_depth=6, learning_rate=0.05)
#             model.fit(X[mask], y[mask])
#             self.models[market] = model
#
#     def _to_matrix(self, features: list[MatchFeatures]):
#         import numpy as np
#         rows = []
#         for f in features:
#             rows.append([
#                 f.home_form_score, f.away_form_score, f.home_streak, f.away_streak,
#                 f.h2h_home_win_rate, f.h2h_avg_goals, f.h2h_btts_rate,
#                 f.home_goals_scored_home, f.home_goals_conceded_home,
#                 f.away_goals_scored_away, f.away_goals_conceded_away,
#                 f.home_xg, f.away_xg, f.total_xg,
#                 f.implied_home_prob, f.implied_draw_prob, f.implied_away_prob,
#                 f.implied_over25_prob, f.implied_btts_prob,
#                 f.league_reliability, f.league_over25_rate, f.league_btts_rate,
#                 f.home_injury_score, f.away_injury_score,
#             ])
#         return np.array(rows)
