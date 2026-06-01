# ============================================================
# PREDICTION ENGINE v2
# Under 4.5, Over 3.5, Team Over 0.5 + safety rating
# ============================================================

from dataclasses import dataclass
from typing import Optional
import math
import logging

logger = logging.getLogger(__name__)


@dataclass
class TeamForm:
    results: list
    goals_scored: list
    goals_conceded: list
    home_results: list
    away_results: list

@dataclass
class H2HRecord:
    total_matches: int
    home_wins: int
    away_wins: int
    draws: int
    home_goals_avg: float
    away_goals_avg: float
    btts_count: int

@dataclass
class TeamSeasonStats:
    goals_scored_home_avg: float
    goals_scored_away_avg: float
    goals_conceded_home_avg: float
    goals_conceded_away_avg: float
    clean_sheets_home: int
    clean_sheets_away: int
    failed_to_score_home: int
    failed_to_score_away: int
    played_home: int
    played_away: int

@dataclass
class InjuryImpact:
    key_players_out: int
    squad_depth_score: float

@dataclass
class OddsData:
    home_win_odds: Optional[float] = None
    draw_odds: Optional[float] = None
    away_win_odds: Optional[float] = None
    over25_odds: Optional[float] = None
    under25_odds: Optional[float] = None
    btts_yes_odds: Optional[float] = None
    btts_no_odds: Optional[float] = None
    over15_odds: Optional[float] = None
    under45_odds: Optional[float] = None

@dataclass
class PredictionWeights:
    recent_form: float = 0.22
    h2h: float = 0.13
    home_away: float = 0.18
    goals_trend: float = 0.15
    odds: float = 0.13
    injury: float = 0.05
    streak: float = 0.05
    league_reliability: float = 0.09

    def normalize(self):
        total = (self.recent_form + self.h2h + self.home_away + self.goals_trend +
                 self.odds + self.injury + self.streak + self.league_reliability)
        f = 1.0 / total
        return PredictionWeights(
            recent_form=self.recent_form*f, h2h=self.h2h*f,
            home_away=self.home_away*f, goals_trend=self.goals_trend*f,
            odds=self.odds*f, injury=self.injury*f,
            streak=self.streak*f, league_reliability=self.league_reliability*f,
        )

@dataclass
class PredictionResult:
    over15_confidence: float
    over25_confidence: float
    over35_confidence: float
    under45_confidence: float
    btts_confidence: float
    home_win_confidence: float
    away_win_confidence: float
    draw_confidence: float
    double_chance_hd: float
    double_chance_ha: float
    double_chance_da: float
    dnb_home_confidence: float
    dnb_away_confidence: float
    home_over05_conf: float
    away_over05_conf: float
    handicap_conf: Optional[float]
    handicap_line: Optional[float]
    top_pick: str
    top_pick_confidence: float
    top_pick_odds: Optional[float]
    value_rating: Optional[float]
    safety_rating: float
    predicted_home_goals: float
    predicted_away_goals: float
    form_score: float
    h2h_score: float
    home_away_score: float
    goals_score: float
    odds_score: float
    injury_score: float
    streak_score: float


class PredictionEngine:

    def __init__(self, weights=None, league_reliability: float = 70.0):
        self.weights = (weights or PredictionWeights()).normalize()
        self.league_reliability = league_reliability

    def _form_score(self, form, is_home):
        results = form.home_results if is_home else form.away_results
        if not results:
            results = form.results
        if not results:
            return 50.0
        w = [math.exp(0.3 * i) for i in range(len(results))]
        total_w = sum(w)
        score = sum((100 if r=='W' else 50 if r=='D' else 0)*wt for r,wt in zip(results,w))
        return score / total_w

    def _home_form_advantage(self, hf, af):
        hs = self._form_score(hf, True)
        as_ = self._form_score(af, False)
        total = hs + as_ + 50
        return (hs/total)*100, (50/total)*100, (as_/total)*100

    def _h2h_scores(self, h2h):
        if h2h.total_matches == 0:
            return 40.0, 25.0, 35.0
        t = h2h.total_matches
        return (h2h.home_wins/t)*100, (h2h.draws/t)*100, (h2h.away_wins/t)*100

    @staticmethod
    def _pmf(k, lam):
        return math.exp(-lam) * (lam**k) / math.factorial(k)

    def _poisson_win_probs(self, lh, la, max_g=10):
        hw = dr = aw = 0.0
        for i in range(max_g):
            for j in range(max_g):
                p = self._pmf(i,lh) * self._pmf(j,la)
                if i>j: hw+=p
                elif i==j: dr+=p
                else: aw+=p
        return hw, dr, aw

    def _goals_probs(self, lh, la):
        lt = lh + la
        p0,p1,p2,p3,p4 = [self._pmf(k,lt) for k in range(5)]
        return (1-p0-p1)*100, (1-p0-p1-p2)*100, (1-p0-p1-p2-p3)*100, (p0+p1+p2+p3+p4)*100

    def _expected_goals(self, hs, as_):
        hxg = (hs.goals_scored_home_avg + as_.goals_conceded_away_avg) / 2
        axg = (as_.goals_scored_away_avg + hs.goals_conceded_home_avg) / 2
        return max(hxg, 0.2), max(axg, 0.2)

    def _team_over05(self, xg):
        return (1 - self._pmf(0, xg)) * 100

    def _btts_conf(self, lh, la):
        return (1 - self._pmf(0,lh)) * (1 - self._pmf(0,la)) * 100

    def _streak_score(self, results):
        if not results: return 0.0
        t = results[0]; n = 0
        for r in results:
            if r == t: n += 1
            else: break
        if t=='W': return min(20, n*4)
        if t=='L': return max(-20, -(n*4))
        return 0.0

    def _injury_adj(self, imp):
        return max(0, min(100, 50 - imp.key_players_out*5 + (imp.squad_depth_score-0.5)*10))

    def _op(self, o):
        return (1/o)*100 if o and o > 1 else None

    def predict(self, home_form, away_form, h2h, home_stats, away_stats,
                home_injury, away_injury, odds) -> PredictionResult:
        w = self.weights

        form_h, form_d, form_a = self._home_form_advantage(home_form, away_form)
        h2h_h, h2h_d, h2h_a   = self._h2h_scores(h2h)
        hxg, axg               = self._expected_goals(home_stats, away_stats)
        ha_h, ha_d, ha_a       = self._poisson_win_probs(hxg, axg)
        ha_h, ha_a             = ha_h*100, ha_a*100
        o15, o25, o35, u45     = self._goals_probs(hxg, axg)

        ops = {
            'home_win': self._op(odds.home_win_odds),
            'draw':     self._op(odds.draw_odds),
            'away_win': self._op(odds.away_win_odds),
            'over25':   self._op(odds.over25_odds),
            'over15':   self._op(odds.over15_odds),
            'btts':     self._op(odds.btts_yes_odds),
            'under45':  self._op(odds.under45_odds),
        }

        inj_h = (self._injury_adj(home_injury) - 50) / 5
        inj_a = (self._injury_adj(away_injury) - 50) / 5
        sk_h  = self._streak_score(home_form.results)
        sk_a  = self._streak_score(away_form.results)

        hc = (w.recent_form*form_h + w.h2h*h2h_h + w.home_away*ha_h +
              w.odds*(ops['home_win'] or 45)) + w.injury*inj_h + w.streak*sk_h
        ac = (w.recent_form*form_a + w.h2h*h2h_a + w.home_away*ha_a +
              w.odds*(ops['away_win'] or 30)) + w.injury*inj_a + w.streak*sk_a
        dc = (w.recent_form*form_d + w.h2h*h2h_d +
              w.home_away*max(100-ha_h-ha_a, 10))

        total = hc + ac + dc
        if total > 0:
            hc = (hc/total)*100; ac = (ac/total)*100; dc = (dc/total)*100

        hc = max(5, min(95, hc)); ac = max(5, min(95, ac)); dc = max(5, min(95, dc))

        o15c  = max(55, min(97, (o15*(1-w.odds)  + (ops['over15']  or o15)*w.odds)))
        o25c  = max(20, min(92, (o25*(1-w.odds)  + (ops['over25']  or o25)*w.odds)))
        o35c  = max(10, min(80, o35))
        u45c  = max(82, min(99, (u45*(1-w.odds)  + (ops['under45'] or u45)*w.odds)))
        btts  = max(20, min(85, self._btts_conf(hxg, axg)))
        ho05  = min(96, self._team_over05(hxg))
        ao05  = min(94, self._team_over05(axg))

        dc_hd = min(98, hc+dc); dc_ha = min(97, hc+ac); dc_da = min(96, dc+ac)
        nt = hc+ac
        dnb_h = (hc/nt*100) if nt>0 else 50.0
        dnb_a = (ac/nt*100) if nt>0 else 50.0

        safety = round(u45c*0.25 + o15c*0.25 + max(dc_hd,dc_da)*0.20 +
                       ho05*0.15 + ao05*0.15, 1)
        safety = min(100, safety * 0.70 + self.league_reliability * 0.30)

        safe_cands = {
            'Under 4.5 Goals': u45c, 'Over 1.5 Goals': o15c,
            'Home or Draw': dc_hd, 'Draw or Away': dc_da,
            'Over 2.5 Goals': o25c, 'BTTS Yes': btts,
            'Home Win': hc, 'Away Win': ac,
        }
        top_pick = max(safe_cands, key=lambda k: safe_cands[k])
        tp_conf  = safe_cands[top_pick]
        tp_odds  = {'Home Win': odds.home_win_odds, 'Away Win': odds.away_win_odds,
                    'Over 2.5 Goals': odds.over25_odds, 'BTTS Yes': odds.btts_yes_odds,
                    'Under 4.5 Goals': odds.under45_odds}.get(top_pick)
        vr = round(tp_conf - (1/tp_odds)*100, 2) if tp_odds and tp_odds > 1 else None

        return PredictionResult(
            over15_confidence=round(o15c,1), over25_confidence=round(o25c,1),
            over35_confidence=round(o35c,1), under45_confidence=round(u45c,1),
            btts_confidence=round(btts,1), home_win_confidence=round(hc,1),
            away_win_confidence=round(ac,1), draw_confidence=round(dc,1),
            double_chance_hd=round(dc_hd,1), double_chance_ha=round(dc_ha,1),
            double_chance_da=round(dc_da,1), dnb_home_confidence=round(dnb_h,1),
            dnb_away_confidence=round(dnb_a,1), home_over05_conf=round(ho05,1),
            away_over05_conf=round(ao05,1), handicap_conf=None, handicap_line=None,
            top_pick=top_pick, top_pick_confidence=round(tp_conf,1),
            top_pick_odds=tp_odds, value_rating=vr, safety_rating=round(safety,1),
            predicted_home_goals=round(hxg,2), predicted_away_goals=round(axg,2),
            form_score=round((form_h+form_a)/2,1), h2h_score=round(h2h_h,1),
            home_away_score=round(ha_h,1), goals_score=round(o25,1),
            odds_score=round(ops['home_win'] or 45,1),
            injury_score=round((self._injury_adj(home_injury)+self._injury_adj(away_injury))/2,1),
            streak_score=round((sk_h+sk_a+40)/2,1),
        )
