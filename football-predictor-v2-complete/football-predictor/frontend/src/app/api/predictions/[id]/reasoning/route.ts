// /api/predictions/[id]/reasoning
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/lib/auth/jwt';
import { cache } from '@/lib/cache/redis';
import { fetchTeamLastFixtures, fetchH2H, fetchTeamStats } from '@/lib/api/api-football';

const PS = process.env.PREDICTION_SERVICE_URL || 'http://localhost:8000';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(req);
  if (auth instanceof NextResponse) return auth;

  const { id: fixtureId } = await params;
  const cacheKey = `reasoning:${fixtureId}`;
  const cached = await cache.get(cacheKey);
  if (cached) return NextResponse.json({ data: cached });

  try {
    const prediction = await prisma.prediction.findUnique({
      where: { fixtureId },
      include: {
        fixture: {
          include: {
            homeTeam: true,
            awayTeam: true,
            competition: true,
          },
        },
      },
    });

    if (!prediction) {
      return NextResponse.json({ error: 'Prediction not found' }, { status: 404 });
    }

    // Return stored reasoning if fresh
    if (prediction.reasoning) {
      const stored = prediction.reasoning as Record<string, unknown>;
      if (Array.isArray(stored['top_insights']) && (stored['top_insights'] as unknown[]).length > 0) {
        await cache.set(cacheKey, stored, 3600);
        return NextResponse.json({ data: stored });
      }
    }

    const { fixture } = prediction;

    // Fetch data for reasoning
    const [homeFormRaw, awayFormRaw, h2hRaw, leagueRel] = await Promise.allSettled([
      fetchTeamLastFixtures(fixture.homeTeam.externalId, 10),
      fetchTeamLastFixtures(fixture.awayTeam.externalId, 10),
      fetchH2H(fixture.homeTeam.externalId, fixture.awayTeam.externalId, 10),
      prisma.leagueReliability.findUnique({
        where: { competitionId: fixture.competitionId },
      }),
    ]);

    function parseResults(raw: PromiseSettledResult<unknown>, teamId: number): string[] {
      if (raw.status !== 'fulfilled') return [];
      const items = ((raw.value as Record<string, unknown>).response as unknown[]) || [];
      return items.slice(0, 10).map((f: unknown) => {
        const fix = f as { teams: { home: { id: number } }; goals: { home: number; away: number } };
        const isHome = fix.teams.home.id === teamId;
        const scored = isHome ? fix.goals.home : fix.goals.away;
        const conceded = isHome ? fix.goals.away : fix.goals.home;
        if (scored === null || conceded === null) return 'D';
        return scored > conceded ? 'W' : scored < conceded ? 'L' : 'D';
      });
    }

    function parseGoals(raw: PromiseSettledResult<unknown>, teamId: number, type: 'scored' | 'conceded'): number[] {
      if (raw.status !== 'fulfilled') return [];
      const items = ((raw.value as Record<string, unknown>).response as unknown[]) || [];
      return items.slice(0, 10).map((f: unknown) => {
        const fix = f as { teams: { home: { id: number } }; goals: { home: number; away: number } };
        const isHome = fix.teams.home.id === teamId;
        if (type === 'scored') return isHome ? (fix.goals.home ?? 0) : (fix.goals.away ?? 0);
        return isHome ? (fix.goals.away ?? 0) : (fix.goals.home ?? 0);
      });
    }

    const homeResults = parseResults(homeFormRaw, fixture.homeTeam.externalId);
    const awayResults = parseResults(awayFormRaw, fixture.awayTeam.externalId);

    // Build H2H stats
    let h2hHomeWins = 0, h2hAwayWins = 0, h2hDraws = 0, h2hBtts = 0, h2hTotal = 0;
    if (h2hRaw.status === 'fulfilled') {
      const h2hItems = ((h2hRaw.value as Record<string, unknown>).response as unknown[]) || [];
      h2hTotal = h2hItems.length;
      h2hItems.forEach((f: unknown) => {
        const fix = f as { teams: { home: { id: number } }; goals: { home: number; away: number } };
        const isHome = fix.teams.home.id === fixture.homeTeam.externalId;
        const homeG = fix.goals.home ?? 0;
        const awayG = fix.goals.away ?? 0;
        if (homeG === awayG) h2hDraws++;
        else if (isHome ? homeG > awayG : awayG > homeG) h2hHomeWins++;
        else h2hAwayWins++;
        if (homeG >= 1 && awayG >= 1) h2hBtts++;
      });
    }

    const rel = leagueRel.status === 'fulfilled' ? leagueRel.value : null;

    // Call reasoning service
    const reasoningRes = await fetch(`${PS}/api/v1/reasoning/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        home_team: fixture.homeTeam.name,
        away_team: fixture.awayTeam.name,
        home_results: homeResults,
        away_results: awayResults,
        home_goals_scored: parseGoals(homeFormRaw, fixture.homeTeam.externalId, 'scored'),
        away_goals_scored: parseGoals(awayFormRaw, fixture.awayTeam.externalId, 'scored'),
        home_goals_conceded: parseGoals(homeFormRaw, fixture.homeTeam.externalId, 'conceded'),
        away_goals_conceded: parseGoals(awayFormRaw, fixture.awayTeam.externalId, 'conceded'),
        h2h_home_wins: h2hHomeWins,
        h2h_away_wins: h2hAwayWins,
        h2h_draws: h2hDraws,
        h2h_total: h2hTotal,
        h2h_btts_count: h2hBtts,
        home_avg_goals_home: prediction.predictedHomeGoals || 1.4,
        home_avg_conceded_home: 1.2,
        away_avg_goals_away: prediction.predictedAwayGoals || 1.1,
        away_avg_conceded_away: 1.5,
        league_over15_rate: rel?.over15Rate || 0.82,
        league_over25_rate: rel?.over25Rate || 0.55,
        league_btts_rate: rel?.bttsRate || 0.50,
        league_name: fixture.competition.name,
        home_injuries: 0,
        away_injuries: 0,
        home_clean_sheets_home: 3,
        away_clean_sheets_away: 2,
      }),
      signal: AbortSignal.timeout(10_000),
    });

    if (!reasoningRes.ok) throw new Error('Reasoning service error');

    const reasoning = await reasoningRes.json();

    // Persist reasoning to prediction record
    await prisma.prediction.update({
      where: { fixtureId },
      data: { reasoning },
    });

    await cache.set(cacheKey, reasoning, 3600); // 1hr cache
    return NextResponse.json({ data: reasoning });
  } catch (err) {
    console.error('[GET reasoning]', err);
    // Return empty reasoning rather than error
    return NextResponse.json({
      data: {
        top_insights: ['Statistical analysis in progress...'],
        over15_reasons: [],
        over25_reasons: [],
        btts_reasons: [],
        home_win_reasons: [],
        away_win_reasons: [],
        draw_reasons: [],
        double_chance_reasons: [],
        under45_reasons: ['Under 4.5 goals hits in ~95% of football matches (very safe)'],
      },
    });
  }
}
