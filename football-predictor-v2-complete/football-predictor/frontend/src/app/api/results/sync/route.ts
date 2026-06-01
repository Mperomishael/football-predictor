// ============================================================
// /api/results/sync — Fetch final scores, resolve predictions
// Called by scheduled job after match day
// ============================================================

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/lib/auth/jwt';
import { fetchFixturesByDate } from '@/lib/api/api-football';
import { cache } from '@/lib/cache/redis';

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req);
  if (auth instanceof NextResponse) return auth;

  const body = await req.json();
  const { date } = body;
  if (!date) return NextResponse.json({ error: 'date required (YYYY-MM-DD)' }, { status: 400 });

  try {
    // Fetch finished fixtures from API-Football
    const apiData = await fetchFixturesByDate(date);
    const finished = apiData.response.filter(f => f.fixture.status.short === 'FT');

    let resolved = 0;
    let errors = 0;

    for (const item of finished) {
      try {
        // Update fixture score
        const fixture = await prisma.fixture.findUnique({
          where: { externalId: item.fixture.id },
          include: {
            prediction: true,
            homeTeam: true,
            awayTeam: true,
          },
        });

        if (!fixture) continue;

        await prisma.fixture.update({
          where: { id: fixture.id },
          data: {
            status: 'FINISHED',
            homeScore: item.goals.home,
            awayScore: item.goals.away,
            htHomeScore: item.score.halftime.home,
            htAwayScore: item.score.halftime.away,
          },
        });

        if (!fixture.prediction || fixture.prediction.resolved) continue;

        const homeGoals = item.goals.home ?? 0;
        const awayGoals = item.goals.away ?? 0;
        const totalGoals = homeGoals + awayGoals;

        // Resolve all prediction items for this fixture
        const items = await prisma.predictionItem.findMany({
          where: { fixtureId: fixture.id, status: 'PENDING' },
        });

        for (const predItem of items) {
          const won = evaluateOutcome(predItem.market, predItem.selection, {
            homeGoals, awayGoals, totalGoals,
            homeTeam: fixture.homeTeam.name,
            awayTeam: fixture.awayTeam.name,
          });

          await prisma.predictionItem.update({
            where: { id: predItem.id },
            data: {
              status: won ? 'WON' : 'LOST',
              resolvedAt: new Date(),
            },
          });
        }

        // Determine top pick outcome
        const topPick = fixture.prediction.topPick;
        const topPickWon = evaluateOutcome(
          topPickToMarket(topPick),
          topPick,
          { homeGoals, awayGoals, totalGoals, homeTeam: fixture.homeTeam.name, awayTeam: fixture.awayTeam.name }
        );

        await prisma.prediction.update({
          where: { id: fixture.prediction.id },
          data: {
            resolved: true,
            correct: topPickWon,
            resolvedAt: new Date(),
          },
        });

        // Update slip statuses
        await resolveSlipItems(fixture.id);

        // Update market performance stats
        await updateMarketPerformance(items.map(item => ({
          market: item.market,
          won: item.status === 'WON',
          odds: item.odds,
          confidence: item.confidence,
        })));

        resolved++;
      } catch (err) {
        console.error(`Error resolving fixture ${item.fixture.id}:`, err);
        errors++;
      }
    }

    // Update confidence calibration data
    await updateCalibrationData();

    // Invalidate caches
    await cache.invalidatePattern('predictions:*');
    await cache.invalidatePattern('analytics:*');

    await prisma.apiUsageLog.create({
      data: {
        provider: 'api-football',
        endpoint: `/fixtures?date=${date}`,
        status: 200,
        userId: auth.payload.userId,
      },
    });

    return NextResponse.json({
      date,
      total_finished: finished.length,
      resolved,
      errors,
    });
  } catch (err) {
    console.error('[POST /api/results/sync]', err);
    return NextResponse.json({ error: 'Sync failed' }, { status: 500 });
  }
}

// ─── OUTCOME EVALUATOR ───────────────────────────────────────

function evaluateOutcome(
  market: string,
  selection: string,
  result: { homeGoals: number; awayGoals: number; totalGoals: number; homeTeam: string; awayTeam: string }
): boolean {
  const { homeGoals, awayGoals, totalGoals, homeTeam, awayTeam } = result;

  switch (market) {
    case 'over15':         return totalGoals >= 2;
    case 'over25':         return totalGoals >= 3;
    case 'over35':         return totalGoals >= 4;
    case 'under45':        return totalGoals <= 4;
    case 'btts':           return homeGoals >= 1 && awayGoals >= 1;
    case 'homeWin':        return homeGoals > awayGoals;
    case 'awayWin':        return awayGoals > homeGoals;
    case 'draw':           return homeGoals === awayGoals;
    case 'doubleChanceHD': return homeGoals >= awayGoals;
    case 'doubleChanceDA': return awayGoals >= homeGoals;
    case 'doubleChanceHA': return homeGoals !== awayGoals;
    case 'dnbHome':        return homeGoals > awayGoals; // void on draw = return stake
    case 'dnbAway':        return awayGoals > homeGoals;
    case 'homeOver05':     return homeGoals >= 1;
    case 'awayOver05':     return awayGoals >= 1;
    default:
      // Fall back to selection string matching
      if (selection.includes('Over 1.5')) return totalGoals >= 2;
      if (selection.includes('Over 2.5')) return totalGoals >= 3;
      if (selection.includes('Under 4.5')) return totalGoals <= 4;
      if (selection.includes('Both Teams Score')) return homeGoals >= 1 && awayGoals >= 1;
      if (selection.includes(homeTeam) && selection.includes('Win')) return homeGoals > awayGoals;
      if (selection.includes(awayTeam) && selection.includes('Win')) return awayGoals > homeGoals;
      return false;
  }
}

function topPickToMarket(topPick: string): string {
  const map: Record<string, string> = {
    'Over 1.5': 'over15', 'Over 2.5': 'over25', 'Under 4.5': 'under45',
    'BTTS': 'btts', 'Home Win': 'homeWin', 'Away Win': 'awayWin', 'Draw': 'draw',
    'Double Chance H/D': 'doubleChanceHD', 'Double Chance D/A': 'doubleChanceDA',
  };
  for (const [label, market] of Object.entries(map)) {
    if (topPick.includes(label)) return market;
  }
  return 'homeWin';
}

async function resolveSlipItems(fixtureId: string) {
  const slipItems = await prisma.predictionItem.findMany({
    where: { fixtureId, slipId: { not: null } },
    include: { slip: { include: { items: true } } },
  });

  const slipIds = [...new Set(slipItems.map(i => i.slipId).filter(Boolean) as string[])];

  for (const slipId of slipIds) {
    const slip = await prisma.slip.findUnique({
      where: { id: slipId },
      include: { items: true },
    });
    if (!slip) continue;

    const allResolved = slip.items.every(i => i.status !== 'PENDING' && i.status !== 'LIVE');
    if (!allResolved) continue;

    const wonLegs   = slip.items.filter(i => i.status === 'WON').length;
    const totalLegs = slip.items.length;
    const allWon    = wonLegs === totalLegs;
    const anyLost   = slip.items.some(i => i.status === 'LOST');

    await prisma.slip.update({
      where: { id: slipId },
      data: {
        status: allWon ? 'WON' : anyLost ? 'LOST' : 'PARTIAL',
        wonLegs,
        totalLegs,
        resolvedAt: new Date(),
      },
    });
  }
}

async function updateMarketPerformance(
  items: { market: string; won: boolean; odds: number; confidence: number }[]
) {
  for (const item of items) {
    await prisma.marketPerformance.upsert({
      where: { market: item.market },
      create: {
        market: item.market,
        totalSlips: 1,
        wonSlips: item.won ? 1 : 0,
        winRate: item.won ? 100 : 0,
        avgOdds: item.odds,
        avgConfidence: item.confidence,
        roi: item.won ? (item.odds - 1) * 100 : -100,
        streak: item.won ? 1 : -1,
      },
      update: {
        totalSlips: { increment: 1 },
        wonSlips: item.won ? { increment: 1 } : undefined,
        // ROI, win rate updated by a separate analytics job
      },
    });
  }
}

async function updateCalibrationData() {
  // Pull resolved items and compute calibration buckets
  const resolvedItems = await prisma.predictionItem.findMany({
    where: { status: { in: ['WON', 'LOST'] }, resolvedAt: { gte: new Date(Date.now() - 90 * 86400000) } },
    select: { market: true, confidence: true, status: true },
    take: 5000,
  });

  const buckets = new Map<string, { total: number; won: number }>();
  for (const item of resolvedItems) {
    const bucket = Math.round(item.confidence / 5) * 5;
    const key = `${item.market}:${bucket}`;
    const existing = buckets.get(key) || { total: 0, won: 0 };
    existing.total++;
    if (item.status === 'WON') existing.won++;
    buckets.set(key, existing);
  }

  for (const [key, data] of buckets.entries()) {
    const [market, bucketStr] = key.split(':');
    const bucket = parseInt(bucketStr);
    const actualWinRate = data.total > 0 ? data.won / data.total : 0;
    const expected = bucket / 100;
    const factor = expected > 0 ? Math.max(0.70, Math.min(1.30, actualWinRate / expected)) : 1.0;

    await prisma.confidenceCalibration.upsert({
      where: { market_confidenceBucket: { market, confidenceBucket: bucket } },
      create: {
        market, confidenceBucket: bucket,
        totalPredictions: data.total,
        wonPredictions: data.won,
        actualWinRate,
        calibrationFactor: factor,
      },
      update: {
        totalPredictions: data.total,
        wonPredictions: data.won,
        actualWinRate,
        calibrationFactor: factor,
      },
    });
  }
}
