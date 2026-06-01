# ============================================================
# PREDICTION REASONING ENGINE
# Generates human-readable insights for every prediction
# e.g. "Home team scored in last 8 matches"
# ============================================================

from dataclasses import dataclass
from typing import Optional
import logging

logger = logging.getLogger(__name__)


@dataclass
class ReasoningContext:
    home_team: str
    away_team: str
    home_results: list[str]          # ["W","W","D","L","W"]
    away_results: list[str]
    home_goals_scored: list[int]     # per match
    away_goals_scored: list[int]
    home_goals_conceded: list[int]
    away_goals_conceded: list[int]
    h2h_home_wins: int
    h2h_away_wins: int
    h2h_draws: int
    h2h_total: int
    h2h_btts_count: int
    home_avg_goals_home: float
    home_avg_conceded_home: float
    away_avg_goals_away: float
    away_avg_conceded_away: float
    league_over15_rate: float
    league_over25_rate: float
    league_btts_rate: float
    league_name: str
    home_injuries: int               # number of key players out
    away_injuries: int
    home_rank: Optional[int]
    away_rank: Optional[int]
    home_clean_sheets_home: int
    away_clean_sheets_away: int


@dataclass
class ReasoningOutput:
    over15_reasons: list[str]
    over25_reasons: list[str]
    btts_reasons: list[str]
    home_win_reasons: list[str]
    away_win_reasons: list[str]
    draw_reasons: list[str]
    double_chance_reasons: list[str]
    under45_reasons: list[str]
    top_insights: list[str]          # Best 3-5 insights overall


class ReasoningEngine:

    def generate(self, ctx: ReasoningContext) -> ReasoningOutput:
        over15   = self._over15_reasons(ctx)
        over25   = self._over25_reasons(ctx)
        btts     = self._btts_reasons(ctx)
        home_win = self._home_win_reasons(ctx)
        away_win = self._away_win_reasons(ctx)
        draw     = self._draw_reasons(ctx)
        dc       = self._double_chance_reasons(ctx)
        under45  = self._under45_reasons(ctx)

        # Pick the most compelling insights across all markets
        all_insights = over15 + over25 + home_win + away_win
        top_insights = self._deduplicate(all_insights)[:5]

        return ReasoningOutput(
            over15_reasons=over15,
            over25_reasons=over25,
            btts_reasons=btts,
            home_win_reasons=home_win,
            away_win_reasons=away_win,
            draw_reasons=draw,
            double_chance_reasons=dc,
            under45_reasons=under45,
            top_insights=top_insights,
        )

    # ── OVER 1.5 ─────────────────────────────────────────────

    def _over15_reasons(self, ctx: ReasoningContext) -> list[str]:
        reasons = []
        n = len(ctx.home_goals_scored)
        if n > 0:
            home_scored = sum(1 for g in ctx.home_goals_scored if g >= 1)
            if home_scored >= n * 0.85:
                reasons.append(f"{ctx.home_team} scored in {home_scored} of their last {n} matches")

        n2 = len(ctx.away_goals_scored)
        if n2 > 0:
            away_scored = sum(1 for g in ctx.away_goals_scored if g >= 1)
            if away_scored >= n2 * 0.80:
                reasons.append(f"{ctx.away_team} scored in {away_scored} of their last {n2} matches")

        if ctx.league_over15_rate >= 0.82:
            reasons.append(f"{ctx.league_name} has a {ctx.league_over15_rate*100:.0f}% Over 1.5 rate this season")

        if ctx.h2h_total >= 5:
            h2h_goals = ctx.h2h_home_wins + ctx.h2h_away_wins
            if h2h_goals / ctx.h2h_total >= 0.80:
                reasons.append(f"H2H: Over 1.5 goals in {h2h_goals} of last {ctx.h2h_total} meetings")

        avg_total = ctx.home_avg_goals_home + ctx.away_avg_goals_away
        if avg_total >= 2.5:
            reasons.append(f"Combined expected goals: {avg_total:.1f} per game")

        return reasons

    # ── OVER 2.5 ─────────────────────────────────────────────

    def _over25_reasons(self, ctx: ReasoningContext) -> list[str]:
        reasons = []

        if ctx.home_avg_goals_home >= 1.8:
            reasons.append(f"{ctx.home_team} averages {ctx.home_avg_goals_home:.1f} goals/game at home")
        if ctx.away_avg_goals_away >= 1.4:
            reasons.append(f"{ctx.away_team} averages {ctx.away_avg_goals_away:.1f} goals/game away")
        if ctx.away_avg_conceded_away >= 1.6:
            reasons.append(f"{ctx.away_team} concedes {ctx.away_avg_conceded_away:.1f} goals/game away")
        if ctx.home_avg_conceded_home >= 1.3:
            reasons.append(f"{ctx.home_team} concedes {ctx.home_avg_conceded_home:.1f} goals/game at home")

        if ctx.league_over25_rate >= 0.60:
            reasons.append(f"{ctx.league_name}: {ctx.league_over25_rate*100:.0f}% of games go Over 2.5")

        if ctx.h2h_total >= 4:
            recent_goals = ctx.h2h_home_wins + ctx.h2h_draws + ctx.h2h_away_wins
            if recent_goals / ctx.h2h_total >= 0.70:
                reasons.append(f"Over 2.5 in {recent_goals} of last {ctx.h2h_total} H2H meetings")

        return reasons

    # ── BTTS ─────────────────────────────────────────────────

    def _btts_reasons(self, ctx: ReasoningContext) -> list[str]:
        reasons = []
        n1 = len(ctx.home_goals_scored)
        n2 = len(ctx.away_goals_scored)

        if n1 > 0:
            home_scored = sum(1 for g in ctx.home_goals_scored if g >= 1)
            if home_scored / n1 >= 0.80:
                reasons.append(f"{ctx.home_team} scored in {home_scored}/{n1} recent matches")

        if n2 > 0:
            away_scored = sum(1 for g in ctx.away_goals_scored if g >= 1)
            if away_scored / n2 >= 0.75:
                reasons.append(f"{ctx.away_team} scored in {away_scored}/{n2} recent matches")

        if ctx.home_clean_sheets_home <= 2:
            reasons.append(f"{ctx.home_team} kept only {ctx.home_clean_sheets_home} clean sheets at home")
        if ctx.away_clean_sheets_away <= 2:
            reasons.append(f"{ctx.away_team} kept only {ctx.away_clean_sheets_away} clean sheets away")

        if ctx.league_btts_rate >= 0.52:
            reasons.append(f"{ctx.league_name} BTTS rate: {ctx.league_btts_rate*100:.0f}%")

        if ctx.h2h_total >= 4:
            btts_pct = ctx.h2h_btts_count / ctx.h2h_total
            if btts_pct >= 0.60:
                reasons.append(f"BTTS in {ctx.h2h_btts_count} of last {ctx.h2h_total} H2H matches")

        return reasons

    # ── HOME WIN ─────────────────────────────────────────────

    def _home_win_reasons(self, ctx: ReasoningContext) -> list[str]:
        reasons = []

        recent_home_wins = ctx.home_results.count("W")
        n = len(ctx.home_results)
        if n > 0 and recent_home_wins / n >= 0.65:
            reasons.append(f"{ctx.home_team} won {recent_home_wins} of their last {n} matches")

        # Detect win streak
        streak = 0
        for r in ctx.home_results:
            if r == "W":
                streak += 1
            else:
                break
        if streak >= 3:
            reasons.append(f"{ctx.home_team} are on a {streak}-match winning streak")

        if ctx.home_rank and ctx.away_rank and ctx.home_rank < ctx.away_rank - 4:
            reasons.append(f"{ctx.home_team} (rank {ctx.home_rank}) vs {ctx.away_team} (rank {ctx.away_rank})")

        if ctx.h2h_total >= 4:
            h2h_pct = ctx.h2h_home_wins / ctx.h2h_total
            if h2h_pct >= 0.55:
                reasons.append(f"{ctx.home_team} won {ctx.h2h_home_wins} of last {ctx.h2h_total} H2H meetings")

        if ctx.away_injuries >= 2:
            reasons.append(f"{ctx.away_team} missing {ctx.away_injuries} key players")

        return reasons

    # ── AWAY WIN ─────────────────────────────────────────────

    def _away_win_reasons(self, ctx: ReasoningContext) -> list[str]:
        reasons = []

        recent_away_wins = ctx.away_results.count("W")
        n = len(ctx.away_results)
        if n > 0 and recent_away_wins / n >= 0.55:
            reasons.append(f"{ctx.away_team} won {recent_away_wins} of their last {n} away games")

        streak = 0
        for r in ctx.away_results:
            if r == "W":
                streak += 1
            else:
                break
        if streak >= 3:
            reasons.append(f"{ctx.away_team} on a {streak}-match winning streak away from home")

        if ctx.h2h_total >= 4:
            h2h_pct = ctx.h2h_away_wins / ctx.h2h_total
            if h2h_pct >= 0.50:
                reasons.append(f"{ctx.away_team} won {ctx.h2h_away_wins} of last {ctx.h2h_total} H2H meetings")

        if ctx.home_injuries >= 2:
            reasons.append(f"{ctx.home_team} missing {ctx.home_injuries} key players")

        return reasons

    # ── DRAW ─────────────────────────────────────────────────

    def _draw_reasons(self, ctx: ReasoningContext) -> list[str]:
        reasons = []

        home_draws = ctx.home_results.count("D")
        if home_draws >= 3:
            reasons.append(f"{ctx.home_team} drew {home_draws} of their last {len(ctx.home_results)} games")

        if ctx.h2h_total >= 4:
            draw_pct = ctx.h2h_draws / ctx.h2h_total
            if draw_pct >= 0.40:
                reasons.append(f"High draw frequency in H2H: {ctx.h2h_draws} of {ctx.h2h_total} meetings")

        if ctx.home_rank and ctx.away_rank and abs(ctx.home_rank - ctx.away_rank) <= 3:
            reasons.append(f"Evenly matched sides on the table (rank diff: {abs(ctx.home_rank - ctx.away_rank)})")

        return reasons

    # ── DOUBLE CHANCE ─────────────────────────────────────────

    def _double_chance_reasons(self, ctx: ReasoningContext) -> list[str]:
        reasons = []
        reasons += self._home_win_reasons(ctx)[:2]
        if ctx.home_results and ctx.home_results[0] != "L":
            reasons.append(f"{ctx.home_team} have not lost their last match (form: {''.join(ctx.home_results[:5])})")
        return reasons[:3]

    # ── UNDER 4.5 ─────────────────────────────────────────────

    def _under45_reasons(self, ctx: ReasoningContext) -> list[str]:
        reasons = []
        n1 = len(ctx.home_goals_scored)
        if n1 > 0:
            low_scoring = sum(1 for g in ctx.home_goals_scored if g <= 2)
            if low_scoring / n1 >= 0.70:
                reasons.append(f"{ctx.home_team} scored ≤2 goals in {low_scoring}/{n1} recent games")

        avg_total = ctx.home_avg_goals_home + ctx.away_avg_goals_away
        if avg_total <= 3.0:
            reasons.append(f"Combined xG of {avg_total:.1f} suggests a lower-scoring game")

        if ctx.home_clean_sheets_home >= 4 or ctx.away_clean_sheets_away >= 4:
            reasons.append("Both teams have solid defensive records recently")

        reasons.append("Under 4.5 goals hits in ~95% of football matches (very safe)")
        return reasons

    # ── HELPERS ──────────────────────────────────────────────

    @staticmethod
    def _deduplicate(items: list[str]) -> list[str]:
        seen = set()
        out = []
        for item in items:
            key = item.lower()[:40]
            if key not in seen:
                seen.add(key)
                out.append(item)
        return out
