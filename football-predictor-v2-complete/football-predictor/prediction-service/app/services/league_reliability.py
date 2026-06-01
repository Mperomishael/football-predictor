# ============================================================
# LEAGUE RELIABILITY SERVICE
# Scores each league's predictability for safer slip selection
# ============================================================

from dataclasses import dataclass, field
from typing import Optional
import logging

logger = logging.getLogger(__name__)


@dataclass
class LeagueStats:
    competition_id: str
    name: str
    country: str
    total_matches: int
    home_wins: int
    draws: int
    away_wins: int
    total_goals: int
    over15_count: int
    over25_count: int
    over35_count: int
    btts_count: int
    # Odds-based upsets: favourite lost
    upset_count: int
    season: int


@dataclass
class LeagueReliabilityScore:
    competition_id: str
    reliability_score: float        # 0-100 overall
    predictability_score: float     # 0-100 (higher = more predictable)
    avg_goals: float
    over15_rate: float
    over25_rate: float
    over35_rate: float
    btts_rate: float
    home_win_rate: float
    draw_rate: float
    away_win_rate: float
    upset_frequency: float          # 0-1
    variance_score: float           # 0=stable, 1=volatile
    tier: str                       # "ELITE" | "RELIABLE" | "MODERATE" | "VOLATILE"
    safe_markets: list[str]         # which markets are safe in this league
    avoid_markets: list[str]        # markets with poor track records


# ─── KNOWN LEAGUE BASELINES ──────────────────────────────────
# Pre-seeded from historical data; updated by the learning system

LEAGUE_BASELINES: dict[int, dict] = {
    # externalId -> baseline stats
    39:  {"name": "Premier League",       "reliability": 78, "predictability": 72, "avg_goals": 2.82, "over25_rate": 0.62, "over15_rate": 0.86, "btts_rate": 0.54, "upset_freq": 0.28, "variance": 0.35},
    140: {"name": "La Liga",              "reliability": 75, "predictability": 70, "avg_goals": 2.65, "over25_rate": 0.57, "over15_rate": 0.83, "btts_rate": 0.50, "upset_freq": 0.27, "variance": 0.33},
    78:  {"name": "Bundesliga",           "reliability": 80, "predictability": 74, "avg_goals": 3.10, "over25_rate": 0.68, "over15_rate": 0.89, "btts_rate": 0.59, "upset_freq": 0.26, "variance": 0.30},
    135: {"name": "Serie A",              "reliability": 73, "predictability": 68, "avg_goals": 2.58, "over25_rate": 0.55, "over15_rate": 0.82, "btts_rate": 0.48, "upset_freq": 0.30, "variance": 0.38},
    61:  {"name": "Ligue 1",              "reliability": 71, "predictability": 65, "avg_goals": 2.60, "over25_rate": 0.56, "over15_rate": 0.82, "btts_rate": 0.50, "upset_freq": 0.32, "variance": 0.40},
    94:  {"name": "Primeira Liga",        "reliability": 69, "predictability": 63, "avg_goals": 2.55, "over25_rate": 0.54, "over15_rate": 0.80, "btts_rate": 0.47, "upset_freq": 0.33, "variance": 0.42},
    88:  {"name": "Eredivisie",           "reliability": 74, "predictability": 68, "avg_goals": 3.20, "over25_rate": 0.70, "over15_rate": 0.90, "btts_rate": 0.60, "upset_freq": 0.27, "variance": 0.33},
    2:   {"name": "Champions League",     "reliability": 76, "predictability": 71, "avg_goals": 2.90, "over25_rate": 0.63, "over15_rate": 0.87, "btts_rate": 0.55, "upset_freq": 0.29, "variance": 0.36},
    3:   {"name": "Europa League",        "reliability": 70, "predictability": 64, "avg_goals": 2.75, "over25_rate": 0.60, "over15_rate": 0.85, "btts_rate": 0.52, "upset_freq": 0.31, "variance": 0.40},
    848: {"name": "Conference League",    "reliability": 65, "predictability": 60, "avg_goals": 2.60, "over25_rate": 0.56, "over15_rate": 0.82, "btts_rate": 0.48, "upset_freq": 0.34, "variance": 0.44},
}


class LeagueReliabilityService:

    def score_league(
        self,
        external_id: int,
        live_stats: Optional[LeagueStats] = None
    ) -> LeagueReliabilityScore:
        """
        Compute reliability score for a league.
        Uses live stats if available, otherwise falls back to known baselines.
        """
        baseline = LEAGUE_BASELINES.get(external_id, {
            "reliability": 55, "predictability": 50, "avg_goals": 2.5,
            "over25_rate": 0.54, "over15_rate": 0.79, "btts_rate": 0.48,
            "upset_freq": 0.35, "variance": 0.50,
        })

        if live_stats and live_stats.total_matches >= 10:
            total = live_stats.total_matches
            avg_goals        = live_stats.total_goals / total
            over15_rate      = live_stats.over15_count / total
            over25_rate      = live_stats.over25_count / total
            over35_rate      = live_stats.over35_count / total
            btts_rate        = live_stats.btts_count / total
            home_win_rate    = live_stats.home_wins / total
            draw_rate        = live_stats.draws / total
            away_win_rate    = live_stats.away_wins / total
            upset_frequency  = live_stats.upset_count / total

            # Variance = distance from expected distribution
            expected_home   = 0.45
            expected_draw   = 0.28
            expected_away   = 0.27
            variance = (
                abs(home_win_rate - expected_home) +
                abs(draw_rate - expected_draw) +
                abs(away_win_rate - expected_away)
            ) / 3

            # Predictability: lower variance + high over15 rate = more predictable
            predictability = max(0, min(100,
                80 - (variance * 100) + (over15_rate * 20) - (upset_frequency * 30)
            ))

            reliability = (predictability * 0.6) + (baseline["reliability"] * 0.4)
        else:
            avg_goals       = baseline["avg_goals"]
            over15_rate     = baseline["over15_rate"]
            over25_rate     = baseline["over25_rate"]
            over35_rate     = over25_rate * 0.6
            btts_rate       = baseline["btts_rate"]
            home_win_rate   = 0.45
            draw_rate       = 0.27
            away_win_rate   = 0.28
            upset_frequency = baseline["upset_freq"]
            variance        = baseline["variance"]
            predictability  = baseline["predictability"]
            reliability     = baseline["reliability"]

        # Determine tier
        tier = (
            "ELITE"     if reliability >= 78 else
            "RELIABLE"  if reliability >= 68 else
            "MODERATE"  if reliability >= 58 else
            "VOLATILE"
        )

        # Determine safe markets for this league
        safe_markets = []
        avoid_markets = []

        if over15_rate >= 0.82:
            safe_markets.append("over15")
        if over25_rate >= 0.60:
            safe_markets.append("over25")
        if home_win_rate >= 0.42:
            safe_markets.append("doubleChanceHD")
        if home_win_rate + draw_rate >= 0.70:
            safe_markets.append("doubleChanceHD")
        if away_win_rate + draw_rate >= 0.50:
            safe_markets.append("doubleChanceDA")
        safe_markets.append("under45")   # almost always safe

        if btts_rate < 0.45:
            avoid_markets.append("btts")
        if upset_frequency > 0.35:
            avoid_markets.append("homeWin")
            avoid_markets.append("awayWin")

        return LeagueReliabilityScore(
            competition_id=str(external_id),
            reliability_score=round(reliability, 1),
            predictability_score=round(predictability, 1),
            avg_goals=round(avg_goals, 2),
            over15_rate=round(over15_rate, 3),
            over25_rate=round(over25_rate, 3),
            over35_rate=round(over35_rate, 3),
            btts_rate=round(btts_rate, 3),
            home_win_rate=round(home_win_rate, 3),
            draw_rate=round(draw_rate, 3),
            away_win_rate=round(away_win_rate, 3),
            upset_frequency=round(upset_frequency, 3),
            variance_score=round(variance, 3),
            tier=tier,
            safe_markets=list(set(safe_markets)),
            avoid_markets=list(set(avoid_markets)),
        )

    def score_all_known(self) -> dict[int, LeagueReliabilityScore]:
        return {
            ext_id: self.score_league(ext_id)
            for ext_id in LEAGUE_BASELINES
        }

    def is_safe_for_engine(
        self,
        external_id: int,
        engine_mode: str,
        market: str
    ) -> bool:
        """Check if a league is suitable for a given engine mode and market."""
        score = self.score_league(external_id)

        thresholds = {
            "SAFE": 68,
            "BALANCED": 58,
            "AGGRESSIVE": 48,
        }
        min_reliability = thresholds.get(engine_mode, 68)

        if score.reliability_score < min_reliability:
            return False
        if market in score.avoid_markets and engine_mode == "SAFE":
            return False
        return True
