# ============================================================
# CORRELATION DETECTOR
# Prevents dangerous correlated picks in the same slip
# e.g. Arsenal Win + Arsenal Over 2.5 + Arsenal BTTS
# ============================================================

from dataclasses import dataclass
from typing import Optional
import logging

logger = logging.getLogger(__name__)


@dataclass
class SlipCandidate:
    fixture_id: str
    home_team: str
    away_team: str
    competition_id: str
    market: str
    selection: str
    odds: float
    confidence: float


@dataclass
class CorrelationResult:
    is_safe: bool
    risk_score: float          # 0.0 (safe) to 1.0 (very risky)
    warnings: list[str]
    correlated_pairs: list[tuple[int, int]]   # indices of correlated items


# ─── MARKET CORRELATION MAP ──────────────────────────────────
# How much markets overlap with each other (0 = independent, 1 = fully correlated)

MARKET_CORRELATION: dict[frozenset, float] = {
    # Same team win + goals = HIGH correlation (if they lose, both fail)
    frozenset({"homeWin", "over25"}):   0.55,
    frozenset({"awayWin", "over25"}):   0.55,
    frozenset({"homeWin", "btts"}):     0.45,
    frozenset({"awayWin", "btts"}):     0.45,
    frozenset({"homeWin", "over15"}):   0.40,
    frozenset({"awayWin", "over15"}):   0.40,

    # Goals markets together = MODERATE correlation
    frozenset({"over25", "btts"}):      0.65,
    frozenset({"over15", "over25"}):    0.70,
    frozenset({"over25", "over35"}):    0.75,
    frozenset({"btts", "over15"}):      0.55,

    # Double chance + win = MODERATE (DC is safer but correlated)
    frozenset({"doubleChanceHD", "homeWin"}):  0.60,
    frozenset({"doubleChanceDA", "awayWin"}):  0.60,
    frozenset({"doubleChanceHA", "homeWin"}):  0.50,
    frozenset({"doubleChanceHA", "awayWin"}):  0.50,

    # DNB + Win = HIGH (same outcome, just insurance on draw)
    frozenset({"dnbHome", "homeWin"}):  0.80,
    frozenset({"dnbAway", "awayWin"}):  0.80,

    # Opposite markets = NEGATIVE correlation (can't both win)
    frozenset({"homeWin", "awayWin"}):  -0.90,
    frozenset({"over15", "under45"}):   0.10,  # almost independent
    frozenset({"over25", "under45"}):   0.20,
}


class CorrelationDetector:

    def analyse_slip(self, candidates: list[SlipCandidate]) -> CorrelationResult:
        """
        Analyse a list of picks for dangerous correlations.
        Returns risk score and warnings.
        """
        if len(candidates) <= 1:
            return CorrelationResult(
                is_safe=True, risk_score=0.0,
                warnings=[], correlated_pairs=[]
            )

        warnings: list[str] = []
        correlated_pairs: list[tuple[int, int]] = []
        total_risk = 0.0
        pair_count = 0

        for i, pick_a in enumerate(candidates):
            for j, pick_b in enumerate(candidates):
                if j <= i:
                    continue

                pair_count += 1
                risk = 0.0

                # ── Same fixture ────────────────────────────────────────
                if pick_a.fixture_id == pick_b.fixture_id:
                    mk = frozenset({pick_a.market, pick_b.market})
                    corr = MARKET_CORRELATION.get(mk, 0.0)

                    if corr >= 0.65:
                        risk = corr
                        warnings.append(
                            f"HIGH CORRELATION: {pick_a.market} + {pick_b.market} "
                            f"in same match ({pick_a.home_team} vs {pick_a.away_team}). "
                            f"If this game fails, both legs lose."
                        )
                        correlated_pairs.append((i, j))
                    elif corr >= 0.45:
                        risk = corr * 0.8
                        warnings.append(
                            f"MODERATE CORRELATION: {pick_a.market} + {pick_b.market} "
                            f"({pick_a.home_team} vs {pick_a.away_team})"
                        )
                        correlated_pairs.append((i, j))
                    elif corr < 0:
                        # Contradictory selections
                        risk = 1.0
                        warnings.append(
                            f"CONTRADICTION: {pick_a.market} and {pick_b.market} "
                            f"cannot both win in the same match!"
                        )
                        correlated_pairs.append((i, j))
                    else:
                        # Same fixture, different markets — inherent correlation
                        risk = 0.30

                # ── Same competition (league correlation) ────────────────
                elif pick_a.competition_id == pick_b.competition_id:
                    # Weekend fixture clusters can move together
                    risk = 0.05

                # ── Cross-match goals markets (weather/pitch correlation) ─
                if pick_a.market in ("over25", "over15") and pick_b.market in ("over25", "over15"):
                    if pick_a.fixture_id != pick_b.fixture_id:
                        # Slight correlation from external factors (wet pitch, defensive style)
                        risk += 0.05

                total_risk += risk

        avg_risk = (total_risk / pair_count) if pair_count > 0 else 0.0

        # Same-fixture duplication is a major red flag
        fixture_ids = [c.fixture_id for c in candidates]
        duplicate_fixtures = len(fixture_ids) != len(set(fixture_ids))
        if duplicate_fixtures:
            warnings.insert(0, "⚠️ Multiple selections from the same fixture detected!")
            avg_risk = max(avg_risk, 0.7)

        is_safe = avg_risk < 0.35 and not duplicate_fixtures

        return CorrelationResult(
            is_safe=is_safe,
            risk_score=round(avg_risk, 3),
            warnings=warnings,
            correlated_pairs=correlated_pairs,
        )

    def remove_highest_correlated(
        self,
        candidates: list[SlipCandidate],
    ) -> list[SlipCandidate]:
        """
        Remove candidates that create the most correlation risk,
        keeping the one with the higher confidence in each pair.
        """
        result = analyse = self.analyse_slip(candidates)

        # Remove one from each highly correlated pair (keep higher confidence)
        to_remove: set[int] = set()
        for i, j in result.correlated_pairs:
            if candidates[i].confidence >= candidates[j].confidence:
                to_remove.add(j)
            else:
                to_remove.add(i)

        cleaned = [c for idx, c in enumerate(candidates) if idx not in to_remove]
        logger.info(f"Correlation cleanup: removed {len(to_remove)} picks, {len(cleaned)} remain")
        return cleaned

    def compute_item_risk(
        self,
        candidate: SlipCandidate,
        existing: list[SlipCandidate],
    ) -> float:
        """
        Compute how much risk one new candidate adds to an existing slip.
        Returns 0.0 (no risk) to 1.0 (very risky).
        """
        if not existing:
            return 0.0

        max_risk = 0.0
        for ex in existing:
            if ex.fixture_id == candidate.fixture_id:
                mk = frozenset({ex.market, candidate.market})
                corr = MARKET_CORRELATION.get(mk, 0.25)
                max_risk = max(max_risk, abs(corr))

        return round(max_risk, 3)


# ─── DIVERSIFICATION SCORER ──────────────────────────────────

def diversity_score(slip_a: list[SlipCandidate], slip_b: list[SlipCandidate]) -> float:
    """
    How different are two slips? 1.0 = completely different, 0.0 = identical.
    """
    ids_a = {(c.fixture_id, c.market) for c in slip_a}
    ids_b = {(c.fixture_id, c.market) for c in slip_b}
    if not ids_a and not ids_b:
        return 1.0
    intersection = len(ids_a & ids_b)
    union = len(ids_a | ids_b)
    jaccard_sim = intersection / union if union > 0 else 0
    return round(1 - jaccard_sim, 3)


def slip_set_diversity(slips: list[list[SlipCandidate]]) -> float:
    """Average pairwise diversity across a set of slips."""
    if len(slips) < 2:
        return 1.0
    total = 0.0
    count = 0
    for i in range(len(slips)):
        for j in range(i + 1, len(slips)):
            total += diversity_score(slips[i], slips[j])
            count += 1
    return round(total / count, 3)
