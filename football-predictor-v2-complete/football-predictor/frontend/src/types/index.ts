// FootIQ v2 Types

export interface User { id: string; email: string; name?: string; role: 'USER'|'ADMIN'|'SUPER_ADMIN'; }
export interface Competition { id: string; externalId: number; name: string; country: string; logo?: string; season: number; isBlacklisted: boolean; }
export interface Team { id: string; externalId: number; name: string; shortName?: string; logo?: string; }

export type FixtureStatus = 'SCHEDULED'|'LIVE'|'HT'|'FINISHED'|'POSTPONED'|'CANCELLED'|'ABANDONED';

export interface FixtureOdds {
  bookmaker: string; homeOdds?: number; drawOdds?: number; awayOdds?: number;
  over15?: number; over25?: number; under45?: number; over35?: number;
  bttsYes?: number; bttsNo?: number; dcHome?: number; dcAway?: number; dcHa?: number;
  dnbHome?: number; dnbAway?: number; fetchedAt: string;
}

export interface FixtureStatistics {
  homePossession?: number; awayPossession?: number; homeShots?: number; awayShots?: number;
  homeShotsTarget?: number; awayShotsTarget?: number; homeCorners?: number; awayCorners?: number;
}

export interface Injury { id: string; team: Team; playerName: string; position?: string; status: 'QUESTIONABLE'|'DOUBTFUL'|'OUT'|'SUSPENDED'; }

export interface Fixture {
  id: string; externalId: number; competition: Competition; homeTeam: Team; awayTeam: Team;
  kickoffAt: string; status: FixtureStatus; homeScore?: number; awayScore?: number;
  htHomeScore?: number; htAwayScore?: number; venue?: string; round?: string;
  prediction?: Prediction; odds?: FixtureOdds[]; statistics?: FixtureStatistics; injuries?: Injury[];
}

export interface Prediction {
  id: string; fixtureId: string; fixture: Fixture; generatedAt: string; engineVersion: string;
  over15Confidence: number; over25Confidence: number; over35Confidence: number;
  under45Confidence: number; bttsConfidence: number;
  homeWinConfidence: number; awayWinConfidence: number; drawConfidence: number;
  doubleChanceHDConf: number; doubleChanceHAConf: number; doubleChanceDAConf: number;
  dnbHomeConfidence: number; dnbAwayConfidence: number;
  homeOver05Conf: number; awayOver05Conf: number;
  handicapConf?: number; handicapLine?: number;
  topPick: string; topPickConfidence: number; topPickOdds?: number; valueRating?: number;
  safetyRating: number;
  predictedHomeGoals?: number; predictedAwayGoals?: number;
  formWeight: number; h2hWeight: number; homeAwayWeight: number; goalsWeight: number;
  oddsWeight: number; injuryWeight: number; streakWeight: number;
  reasoning?: unknown;
  resolved: boolean; correct?: boolean;
}

export type PredictionMarket = 'over15'|'over25'|'over35'|'under45'|'btts'|'homeWin'|'awayWin'|'draw'|'doubleChanceHD'|'doubleChanceHA'|'doubleChanceDA'|'dnbHome'|'dnbAway'|'homeOver05'|'awayOver05'|'handicap';
export type EngineMode = 'SAFE'|'BALANCED'|'AGGRESSIVE';
export type RiskLevel = 'SAFE'|'MODERATE'|'AGGRESSIVE';

export interface SlipLeg { fixtureId: string; fixture?: Fixture; market: string; selection: string; odds: number; confidence: number; reasoning?: string; }
export interface Slip { id: string; slipIndex: number; combinedOdds: number; targetOdds: number; targetReached: boolean; safetyScore: number; diversityScore: number; correlationRisk: number; engineMode: EngineMode; status: string; items: Array<SlipLeg & { status: string }>; wonLegs?: number; totalLegs?: number; }
export interface SlipSession { id: string; engineMode: EngineMode; targetOdds: number; numSlipsReq: number; minConfidence: number; allowedMarkets: string[]; generatedAt: string; safetyWarning?: string; slips: Slip[]; }
export interface AccumulatorLeg { fixtureId: string; fixture: Fixture; market: string; selection: string; odds: number; confidence: number; }
export interface Accumulator { id: string; name?: string; targetOdds: number; actualOdds: number; riskLevel: RiskLevel; markets: string[]; status: string; legs: AccumulatorLeg[]; createdAt: string; }

export interface LeagueReliabilityScore { external_id: number; name: string; reliability_score: number; predictability_score: number; tier: 'ELITE'|'RELIABLE'|'MODERATE'|'VOLATILE'; avg_goals: number; over15_rate: number; over25_rate: number; btts_rate: number; upset_frequency: number; variance_score: number; safe_markets: string[]; avoid_markets: string[]; }
export interface MarketPerformance { market: string; total: number; won: number; win_rate: number; avg_odds: number; roi: number; }
export interface CalibrationBucket { bucket: number; total: number; won: number; actual_win_rate: number; calibration_error: number; }

export interface ApiResponse<T> { data: T; message?: string; pagination?: { page: number; limit: number; total: number; totalPages: number }; }
export interface FixtureFilters { date?: string; competitionId?: string; status?: FixtureStatus; minConfidence?: number; market?: PredictionMarket; page?: number; limit?: number; }
export interface PredictionWeights { id: string; recentFormWeight: number; h2hWeight: number; homeAwayWeight: number; goalsTrendWeight: number; oddsWeight: number; injuryWeight: number; streakWeight: number; leagueReliabilityWeight: number; isActive: boolean; updatedAt: string; }
