// ============================================================
// API-FOOTBALL SERVICE
// Real integration with retry logic, rate limiting & caching
// ============================================================

import { Competition, Team, Fixture, Standing, Injury, FixtureStatistics } from '@/types';

const BASE_URL = 'https://v3.football.api-sports.io';
const API_KEY = process.env.API_FOOTBALL_KEY!;

// ─── RETRY LOGIC ─────────────────────────────────────────────

interface RetryOptions {
  maxRetries?: number;
  delayMs?: number;
  backoffMultiplier?: number;
}

async function fetchWithRetry<T>(
  url: string,
  options: RequestInit,
  retryOpts: RetryOptions = {}
): Promise<T> {
  const { maxRetries = 3, delayMs = 1000, backoffMultiplier = 2 } = retryOpts;
  let lastError: Error;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const res = await fetch(url, options);

      if (res.status === 429) {
        const retryAfter = parseInt(res.headers.get('retry-after') || '60');
        await sleep(retryAfter * 1000);
        continue;
      }

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}: ${res.statusText}`);
      }

      return res.json() as Promise<T>;
    } catch (err) {
      lastError = err as Error;
      if (attempt < maxRetries) {
        await sleep(delayMs * Math.pow(backoffMultiplier, attempt));
      }
    }
  }

  throw lastError!;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ─── BASE REQUEST ────────────────────────────────────────────

async function apiRequest<T>(endpoint: string, params: Record<string, string | number> = {}): Promise<T> {
  const searchParams = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => searchParams.set(k, String(v)));

  const url = `${BASE_URL}${endpoint}?${searchParams}`;
  return fetchWithRetry<T>(url, {
    headers: {
      'x-rapidapi-host': 'v3.football.api-sports.io',
      'x-rapidapi-key': API_KEY,
    },
    next: { revalidate: 300 }, // 5-min cache via Next.js
  });
}

// ─── FIXTURES ────────────────────────────────────────────────

export interface ApiFootballFixtureResponse {
  response: Array<{
    fixture: {
      id: number;
      date: string;
      status: { short: string; long: string };
      venue: { name: string; city: string } | null;
      referee: string | null;
    };
    league: {
      id: number;
      name: string;
      country: string;
      logo: string;
      season: number;
      round: string;
    };
    teams: {
      home: { id: number; name: string; logo: string };
      away: { id: number; name: string; logo: string };
    };
    goals: { home: number | null; away: number | null };
    score: {
      halftime: { home: number | null; away: number | null };
    };
  }>;
}

export async function fetchFixturesByDate(date: string): Promise<ApiFootballFixtureResponse> {
  return apiRequest('/fixtures', { date, timezone: 'UTC' });
}

export async function fetchFixtureById(id: number): Promise<ApiFootballFixtureResponse> {
  return apiRequest('/fixtures', { id });
}

export async function fetchLiveFixtures(): Promise<ApiFootballFixtureResponse> {
  return apiRequest('/fixtures', { live: 'all' });
}

// ─── STATISTICS ──────────────────────────────────────────────

export interface ApiFootballStatsResponse {
  response: Array<{
    team: { id: number; name: string };
    statistics: Array<{ type: string; value: string | number | null }>;
  }>;
}

export async function fetchFixtureStatistics(fixtureId: number): Promise<ApiFootballStatsResponse> {
  return apiRequest('/fixtures/statistics', { fixture: fixtureId });
}

// ─── STANDINGS ───────────────────────────────────────────────

export interface ApiFootballStandingsResponse {
  response: Array<{
    league: {
      id: number;
      standings: Array<
        Array<{
          rank: number;
          team: { id: number; name: string; logo: string };
          points: number;
          goalsDiff: number;
          all: { played: number; win: number; draw: number; lose: number; goals: { for: number; against: number } };
          form: string;
        }>
      >;
    };
  }>;
}

export async function fetchStandings(leagueId: number, season: number): Promise<ApiFootballStandingsResponse> {
  return apiRequest('/standings', { league: leagueId, season });
}

// ─── HEAD-TO-HEAD ────────────────────────────────────────────

export async function fetchH2H(team1Id: number, team2Id: number, last = 10) {
  return apiRequest('/fixtures/headtohead', {
    h2h: `${team1Id}-${team2Id}`,
    last,
  });
}

// ─── TEAM FORM ───────────────────────────────────────────────

export async function fetchTeamLastFixtures(teamId: number, last = 10) {
  return apiRequest('/fixtures', { team: teamId, last, status: 'FT' });
}

// ─── INJURIES ────────────────────────────────────────────────

export interface ApiFootballInjuriesResponse {
  response: Array<{
    player: { id: number; name: string; type: string; reason: string };
    team: { id: number; name: string; logo: string };
  }>;
}

export async function fetchInjuries(fixtureId: number): Promise<ApiFootballInjuriesResponse> {
  return apiRequest('/injuries', { fixture: fixtureId });
}

// ─── TEAM STATS ──────────────────────────────────────────────

export interface ApiFootballTeamStatsResponse {
  response: {
    team: { id: number; name: string };
    fixtures: {
      played: { home: number; away: number; total: number };
      wins: { home: number; away: number; total: number };
      draws: { home: number; away: number; total: number };
      loses: { home: number; away: number; total: number };
    };
    goals: {
      for: { average: { home: string; away: string; total: string }; total: { home: number; away: number } };
      against: { average: { home: string; away: string; total: string }; total: { home: number; away: number } };
    };
    clean_sheet: { home: number; away: number; total: number };
    failed_to_score: { home: number; away: number; total: number };
    form: string;
  };
}

export async function fetchTeamStats(teamId: number, leagueId: number, season: number): Promise<ApiFootballTeamStatsResponse> {
  return apiRequest('/teams/statistics', { team: teamId, league: leagueId, season });
}

// ─── LEAGUES ─────────────────────────────────────────────────

export async function fetchLeagues(country?: string, season?: number) {
  const params: Record<string, string | number> = { type: 'league' };
  if (country) params.country = country;
  if (season) params.season = season;
  return apiRequest('/leagues', params);
}
