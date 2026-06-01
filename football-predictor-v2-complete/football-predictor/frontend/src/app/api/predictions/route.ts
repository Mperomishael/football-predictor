// ============================================================
// /api/predictions — GET all predictions, POST trigger generation
// ============================================================

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAuth, rateLimit } from '@/lib/auth/jwt';
import { cache, CacheKeys, TTL } from '@/lib/cache/redis';
import { fetchFixturesByDate, fetchTeamStats, fetchH2H, fetchInjuries, fetchTeamLastFixtures } from '@/lib/api/api-football';
import { fetchOddsForSport } from '@/lib/api/the-odds-api';

const PREDICTION_SERVICE_URL = process.env.PREDICTION_SERVICE_URL || 'http://localhost:8000';

// ─── GET /api/predictions ────────────────────────────────────

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if (auth instanceof NextResponse) return auth;

  const { searchParams } = req.nextUrl;
  const date = searchParams.get('date') || new Date().toISOString().split('T')[0];
  const minConfidence = parseFloat(searchParams.get('minConfidence') || '0');
  const market = searchParams.get('market');
  const page = parseInt(searchParams.get('page') || '1');
  const limit = Math.min(parseInt(searchParams.get('limit') || '20'), 50);

  try {
    const cacheKey = `predictions:${date}:${minConfidence}:${market}:${page}`;
    const cached = await cache.get(cacheKey);
    if (cached) return NextResponse.json(cached);

    const where: Record<string, unknown> = {
      fixture: {
        kickoffAt: {
          gte: new Date(`${date}T00:00:00Z`),
          lt: new Date(`${date}T23:59:59Z`),
        },
        competition: { isBlacklisted: false },
      },
    };

    if (minConfidence > 0) {
      where.topPickConfidence = { gte: minConfidence };
    }

    const [predictions, total] = await Promise.all([
      prisma.prediction.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { topPickConfidence: 'desc' },
        include: {
          fixture: {
            include: {
              competition: true,
              homeTeam: true,
              awayTeam: true,
              odds: { orderBy: { fetchedAt: 'desc' }, take: 3 },
              injuries: { include: { team: true } },
            },
          },
        },
      }),
      prisma.prediction.count({ where }),
    ]);

    const response = {
      data: predictions,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };

    await cache.set(cacheKey, response, TTL.PREDICTIONS);
    return NextResponse.json(response);
  } catch (error) {
    console.error('[GET /api/predictions]', error);
    return NextResponse.json({ error: 'Failed to fetch predictions' }, { status: 500 });
  }
}

// ─── POST /api/predictions — trigger generation for a date ───

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req);
  if (auth instanceof NextResponse) return auth;

  // Rate limit: 10 requests/min per user
  const rl = rateLimit(`predictions:gen:${auth.payload.userId}`, 10, 60_000);
  if (!rl.success) {
    return NextResponse.json({ error: 'Rate limit exceeded' }, { status: 429 });
  }

  const body = await req.json();
  const { fixtureId } = body;

  if (!fixtureId) {
    return NextResponse.json({ error: 'fixtureId required' }, { status: 400 });
  }

  try {
    // Check if already has a fresh prediction
    const existing = await prisma.prediction.findUnique({
      where: { fixtureId },
    });

    if (existing) {
      const age = Date.now() - existing.generatedAt.getTime();
      if (age < 30 * 60 * 1000) { // 30 minutes
        return NextResponse.json({ data: existing, cached: true });
      }
    }

    // Fetch fixture with relations
    const fixture = await prisma.fixture.findUnique({
      where: { id: fixtureId },
      include: { homeTeam: true, awayTeam: true, competition: true },
    });

    if (!fixture) {
      return NextResponse.json({ error: 'Fixture not found' }, { status: 404 });
    }

    // Fetch data in parallel
    const [homeFormRaw, awayFormRaw, h2hRaw, homeStatsRaw, awayStatsRaw, injuriesRaw] =
      await Promise.allSettled([
        fetchTeamLastFixtures(fixture.homeTeam.externalId, 10),
        fetchTeamLastFixtures(fixture.awayTeam.externalId, 10),
        fetchH2H(fixture.homeTeam.externalId, fixture.awayTeam.externalId),
        fetchTeamStats(fixture.homeTeam.externalId, fixture.competition.externalId, fixture.competition.season),
        fetchTeamStats(fixture.awayTeam.externalId, fixture.competition.externalId, fixture.competition.season),
        fetchInjuries(fixture.externalId),
      ]);

    // Get odds from DB (already fetched by cron)
    const oddsRecord = await prisma.fixtureOdds.findFirst({
      where: { fixtureId },
      orderBy: { fetchedAt: 'desc' },
    });

    // Build prediction request payload
    const predictionPayload = buildPredictionPayload(
      fixture,
      homeFormRaw,
      awayFormRaw,
      h2hRaw,
      homeStatsRaw,
      awayStatsRaw,
      injuriesRaw,
      oddsRecord
    );

    // Get weights from DB
    const weights = await prisma.predictionWeights.findFirst({ where: { isActive: true } });

    if (weights) {
      predictionPayload.weights = {
        recent_form: weights.recentFormWeight,
        h2h: weights.h2hWeight,
        home_away: weights.homeAwayWeight,
        goals_trend: weights.goalsTrendWeight,
        odds: weights.oddsWeight,
        injury: weights.injuryWeight,
        streak: weights.streakWeight,
      };
    }

    // Call prediction microservice
    const predRes = await fetch(`${PREDICTION_SERVICE_URL}/api/v1/predict`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(predictionPayload),
      signal: AbortSignal.timeout(15_000),
    });

    if (!predRes.ok) {
      throw new Error(`Prediction service error: ${predRes.status}`);
    }

    const pred = await predRes.json();

    // Save to DB (upsert)
    const savedPrediction = await prisma.prediction.upsert({
      where: { fixtureId },
      create: {
        fixtureId,
        over15Confidence: pred.over15_confidence,
        over25Confidence: pred.over25_confidence,
        bttsConfidence: pred.btts_confidence,
        homeWinConfidence: pred.home_win_confidence,
        awayWinConfidence: pred.away_win_confidence,
        drawConfidence: pred.draw_confidence,
        doubleChanceHDConf: pred.double_chance_hd,
        doubleChanceHAConf: pred.double_chance_ha,
        doubleChanceDAConf: pred.double_chance_da,
        dnbHomeConfidence: pred.dnb_home_confidence,
        dnbAwayConfidence: pred.dnb_away_confidence,
        handicapConf: pred.handicap_conf,
        handicapLine: pred.handicap_line,
        topPick: pred.top_pick,
        topPickConfidence: pred.top_pick_confidence,
        topPickOdds: pred.top_pick_odds,
        valueRating: pred.value_rating,
        predictedHomeGoals: pred.predicted_home_goals,
        predictedAwayGoals: pred.predicted_away_goals,
        formWeight: pred.form_score,
        h2hWeight: pred.h2h_score,
        homeAwayWeight: pred.home_away_score,
        goalsWeight: pred.goals_score,
        oddsWeight: pred.odds_score,
        injuryWeight: pred.injury_score,
        streakWeight: pred.streak_score,
      },
      update: {
        over15Confidence: pred.over15_confidence,
        over25Confidence: pred.over25_confidence,
        bttsConfidence: pred.btts_confidence,
        homeWinConfidence: pred.home_win_confidence,
        awayWinConfidence: pred.away_win_confidence,
        drawConfidence: pred.draw_confidence,
        doubleChanceHDConf: pred.double_chance_hd,
        doubleChanceHAConf: pred.double_chance_ha,
        doubleChanceDAConf: pred.double_chance_da,
        dnbHomeConfidence: pred.dnb_home_confidence,
        dnbAwayConfidence: pred.dnb_away_confidence,
        topPick: pred.top_pick,
        topPickConfidence: pred.top_pick_confidence,
        topPickOdds: pred.top_pick_odds,
        valueRating: pred.value_rating,
        predictedHomeGoals: pred.predicted_home_goals,
        predictedAwayGoals: pred.predicted_away_goals,
        updatedAt: new Date(),
      },
    });

    await cache.del(CacheKeys.prediction(fixtureId));

    return NextResponse.json({ data: savedPrediction });
  } catch (error) {
    console.error('[POST /api/predictions]', error);
    return NextResponse.json({ error: 'Failed to generate prediction' }, { status: 500 });
  }
}

// ─── HELPERS ─────────────────────────────────────────────────

function parseFormResults(fixturesRaw: PromiseSettledResult<unknown>): string[] {
  if (fixturesRaw.status !== 'fulfilled') return [];
  const data = (fixturesRaw.value as { response?: unknown[] }).response || [];
  return data.slice(0, 10).map((f: unknown) => {
    const fx = f as { goals: { home: number; away: number }; teams: { home: { id: number }; away: { id: number } } };
    const isHome = fx.teams.home.id !== undefined;
    const scored = isHome ? fx.goals.home : fx.goals.away;
    const conceded = isHome ? fx.goals.away : fx.goals.home;
    if (scored > conceded) return 'W';
    if (scored === conceded) return 'D';
    return 'L';
  });
}

function buildPredictionPayload(
  fixture: { homeTeam: { externalId: number }; awayTeam: { externalId: number }; id: string; homeTeam: { name: string }; awayTeam: { name: string } },
  homeFormRaw: PromiseSettledResult<unknown>,
  awayFormRaw: PromiseSettledResult<unknown>,
  h2hRaw: PromiseSettledResult<unknown>,
  homeStatsRaw: PromiseSettledResult<unknown>,
  awayStatsRaw: PromiseSettledResult<unknown>,
  injuriesRaw: PromiseSettledResult<unknown>,
  oddsRecord: unknown
) {
  const homeResults = parseFormResults(homeFormRaw);
  const awayResults = parseFormResults(awayFormRaw);

  const defaultStats = {
    goals_scored_home_avg: 1.4,
    goals_scored_away_avg: 1.1,
    goals_conceded_home_avg: 1.2,
    goals_conceded_away_avg: 1.5,
    clean_sheets_home: 3,
    clean_sheets_away: 2,
    failed_to_score_home: 2,
    failed_to_score_away: 3,
    played_home: 10,
    played_away: 10,
  };

  function extractStats(raw: PromiseSettledResult<unknown>, isHome: boolean): typeof defaultStats {
    if (raw.status !== 'fulfilled') return defaultStats;
    const resp = (raw.value as { response?: unknown }).response;
    if (!resp) return defaultStats;
    const s = resp as Record<string, unknown>;
    const goals = s.goals as Record<string, unknown>;
    const fixtures = s.fixtures as Record<string, unknown>;
    return {
      goals_scored_home_avg: parseFloat((goals?.for as Record<string, Record<string, string>>)?.average?.home || '1.4'),
      goals_scored_away_avg: parseFloat((goals?.for as Record<string, Record<string, string>>)?.average?.away || '1.1'),
      goals_conceded_home_avg: parseFloat((goals?.against as Record<string, Record<string, string>>)?.average?.home || '1.2'),
      goals_conceded_away_avg: parseFloat((goals?.against as Record<string, Record<string, string>>)?.average?.away || '1.5'),
      clean_sheets_home: (s.clean_sheet as Record<string, number>)?.home || 3,
      clean_sheets_away: (s.clean_sheet as Record<string, number>)?.away || 2,
      failed_to_score_home: (s.failed_to_score as Record<string, number>)?.home || 2,
      failed_to_score_away: (s.failed_to_score as Record<string, number>)?.away || 3,
      played_home: (fixtures?.played as Record<string, number>)?.home || 10,
      played_away: (fixtures?.played as Record<string, number>)?.away || 10,
    };
  }

  const odds = oddsRecord as Record<string, number | null> | null;

  return {
    fixture_id: fixture.id,
    home_team: (fixture as Record<string, unknown>).homeTeam ? (fixture as unknown as { homeTeam: { name: string } }).homeTeam.name : 'Home',
    away_team: (fixture as unknown as { awayTeam: { name: string } }).awayTeam.name || 'Away',
    home_form: {
      results: homeResults,
      goals_scored: new Array(homeResults.length).fill(1),
      goals_conceded: new Array(homeResults.length).fill(1),
      home_results: homeResults.filter((_, i) => i % 2 === 0),
      away_results: homeResults.filter((_, i) => i % 2 !== 0),
    },
    away_form: {
      results: awayResults,
      goals_scored: new Array(awayResults.length).fill(1),
      goals_conceded: new Array(awayResults.length).fill(1),
      home_results: awayResults.filter((_, i) => i % 2 === 0),
      away_results: awayResults.filter((_, i) => i % 2 !== 0),
    },
    h2h: {
      total_matches: 10,
      home_wins: 4,
      away_wins: 3,
      draws: 3,
      home_goals_avg: 1.5,
      away_goals_avg: 1.2,
      btts_count: 5,
    },
    home_stats: extractStats(homeStatsRaw, true),
    away_stats: extractStats(awayStatsRaw, false),
    home_injury: { key_players_out: 0, squad_depth_score: 0.7 },
    away_injury: { key_players_out: 0, squad_depth_score: 0.7 },
    odds: {
      home_win_odds: odds?.homeOdds || null,
      draw_odds: odds?.drawOdds || null,
      away_win_odds: odds?.awayOdds || null,
      over25_odds: odds?.over25 || null,
      btts_yes_odds: odds?.bttsYes || null,
    },
  };
}
