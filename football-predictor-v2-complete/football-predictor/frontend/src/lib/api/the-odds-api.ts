// ============================================================
// THE ODDS API SERVICE
// Real-time odds from multiple bookmakers
// ============================================================

const BASE_URL = 'https://api.the-odds-api.com/v4';
const API_KEY = process.env.THE_ODDS_API_KEY!;

// ─── TYPES ───────────────────────────────────────────────────

export interface OddsApiGame {
  id: string;
  sport_key: string;
  sport_title: string;
  commence_time: string;
  home_team: string;
  away_team: string;
  bookmakers: OddsApiBookmaker[];
}

export interface OddsApiBookmaker {
  key: string;
  title: string;
  last_update: string;
  markets: OddsApiMarket[];
}

export interface OddsApiMarket {
  key: string;
  last_update: string;
  outcomes: OddsApiOutcome[];
}

export interface OddsApiOutcome {
  name: string;
  price: number;
  point?: number;
}

// ─── SPORTS MAPPING ──────────────────────────────────────────

export const FOOTBALL_SPORTS: Record<string, string> = {
  'soccer_epl': 'English Premier League',
  'soccer_spain_la_liga': 'La Liga',
  'soccer_germany_bundesliga': 'Bundesliga',
  'soccer_italy_serie_a': 'Serie A',
  'soccer_france_ligue_one': 'Ligue 1',
  'soccer_uefa_champs_league': 'Champions League',
  'soccer_uefa_europa_league': 'Europa League',
  'soccer_portugal_primeira_liga': 'Primeira Liga',
  'soccer_netherlands_eredivisie': 'Eredivisie',
  'soccer_turkey_super_league': 'Süper Lig',
};

// ─── FETCH WITH RETRY ────────────────────────────────────────

async function oddsRequest<T>(
  endpoint: string,
  params: Record<string, string> = {}
): Promise<{ data: T; remainingRequests: number; usedRequests: number }> {
  const searchParams = new URLSearchParams({ apiKey: API_KEY, ...params });
  const url = `${BASE_URL}${endpoint}?${searchParams}`;

  let lastError: Error | undefined;

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url, {
        next: { revalidate: 60 }, // 1-minute cache
      });

      const remainingRequests = parseInt(res.headers.get('x-requests-remaining') || '0');
      const usedRequests = parseInt(res.headers.get('x-requests-used') || '0');

      if (res.status === 429) {
        await new Promise(r => setTimeout(r, 5000 * (attempt + 1)));
        continue;
      }

      if (!res.ok) throw new Error(`Odds API error: ${res.status}`);

      const data = await res.json() as T;
      return { data, remainingRequests, usedRequests };
    } catch (err) {
      lastError = err as Error;
      await new Promise(r => setTimeout(r, 1000 * (attempt + 1)));
    }
  }

  throw lastError || new Error('Odds API request failed');
}

// ─── GET SPORTS ──────────────────────────────────────────────

export async function fetchAvailableSports() {
  return oddsRequest<Array<{ key: string; group: string; title: string; active: boolean }>>('/sports');
}

// ─── GET ODDS ────────────────────────────────────────────────

export type OddsMarket = 'h2h' | 'totals' | 'btts' | 'double_chance' | 'draw_no_bet' | 'spreads';
export type OddsRegion = 'uk' | 'eu' | 'us' | 'au';

export async function fetchOddsForSport(
  sportKey: string,
  markets: OddsMarket[] = ['h2h', 'totals', 'btts'],
  regions: OddsRegion[] = ['uk', 'eu']
) {
  return oddsRequest<OddsApiGame[]>(`/sports/${sportKey}/odds`, {
    markets: markets.join(','),
    regions: regions.join(','),
    oddsFormat: 'decimal',
    dateFormat: 'iso',
  });
}

// ─── GET SCORES ──────────────────────────────────────────────

export async function fetchScores(sportKey: string, daysFrom = 1) {
  return oddsRequest<OddsApiGame[]>(`/sports/${sportKey}/scores`, {
    daysFrom: String(daysFrom),
  });
}

// ─── GET ALL FOOTBALL ODDS ───────────────────────────────────

export async function fetchAllFootballOdds(
  markets: OddsMarket[] = ['h2h', 'totals']
): Promise<OddsApiGame[]> {
  const allGames: OddsApiGame[] = [];

  const sportKeys = Object.keys(FOOTBALL_SPORTS);
  // Process in batches to conserve API quota
  for (const sportKey of sportKeys.slice(0, 5)) {
    try {
      const { data } = await fetchOddsForSport(sportKey, markets);
      allGames.push(...data);
      // Small delay to be a good API citizen
      await new Promise(r => setTimeout(r, 200));
    } catch (err) {
      console.error(`Failed to fetch odds for ${sportKey}:`, err);
    }
  }

  return allGames;
}

// ─── BEST ODDS CALCULATOR ────────────────────────────────────

export function getBestOdds(game: OddsApiGame, market: OddsMarket) {
  const bestOdds: Record<string, number> = {};

  for (const bookmaker of game.bookmakers) {
    const mkt = bookmaker.markets.find(m => m.key === market);
    if (!mkt) continue;

    for (const outcome of mkt.outcomes) {
      if (!bestOdds[outcome.name] || outcome.price > bestOdds[outcome.name]) {
        bestOdds[outcome.name] = outcome.price;
      }
    }
  }

  return bestOdds;
}

// ─── IMPLIED PROBABILITY ─────────────────────────────────────

export function oddsToImpliedProbability(decimal: number): number {
  return (1 / decimal) * 100;
}

export function impliedProbabilityToOdds(probability: number): number {
  return 100 / probability;
}

export function calculateValueEdge(
  confidence: number,
  odds: number
): number {
  const impliedProb = oddsToImpliedProbability(odds);
  return confidence - impliedProb;
}
