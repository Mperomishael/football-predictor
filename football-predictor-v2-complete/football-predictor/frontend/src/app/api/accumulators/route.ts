// ============================================================
// /api/accumulators — Build and save accumulators
// ============================================================

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAuth, rateLimit } from '@/lib/auth/jwt';

const PREDICTION_SERVICE_URL = process.env.PREDICTION_SERVICE_URL || 'http://localhost:8000';

// ─── GET — user's accumulators ───────────────────────────────

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if (auth instanceof NextResponse) return auth;

  const accumulators = await prisma.accumulator.findMany({
    where: { userId: auth.payload.userId },
    orderBy: { createdAt: 'desc' },
    take: 20,
    include: { legs: true },
  });

  return NextResponse.json({ data: accumulators });
}

// ─── POST — build new accumulator ────────────────────────────

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req);
  if (auth instanceof NextResponse) return auth;

  const rl = rateLimit(`accum:${auth.payload.userId}`, 20, 60_000);
  if (!rl.success) return NextResponse.json({ error: 'Rate limit exceeded' }, { status: 429 });

  const body = await req.json();
  const { targetOdds, riskLevel, markets, minConfidence = 60, maxLegs = 8, date } = body;

  if (!targetOdds || !riskLevel || !markets?.length) {
    return NextResponse.json({ error: 'targetOdds, riskLevel, markets required' }, { status: 400 });
  }

  try {
    const queryDate = date || new Date().toISOString().split('T')[0];

    // Load predictions for the day
    const predictions = await prisma.prediction.findMany({
      where: {
        fixture: {
          kickoffAt: {
            gte: new Date(`${queryDate}T00:00:00Z`),
            lt: new Date(`${queryDate}T23:59:59Z`),
          },
          competition: { isBlacklisted: false },
          status: 'SCHEDULED',
        },
        topPickConfidence: { gte: minConfidence },
      },
      include: {
        fixture: {
          include: {
            homeTeam: true,
            awayTeam: true,
            odds: { orderBy: { fetchedAt: 'desc' }, take: 1 },
          },
        },
      },
    });

    // Shape for prediction service
    const predPayloads = predictions.map(p => ({
      fixture_id: p.fixtureId,
      home_team: p.fixture.homeTeam.name,
      away_team: p.fixture.awayTeam.name,
      over15_confidence: p.over15Confidence,
      over25_confidence: p.over25Confidence,
      btts_confidence: p.bttsConfidence,
      home_win_confidence: p.homeWinConfidence,
      away_win_confidence: p.awayWinConfidence,
      draw_confidence: p.drawConfidence,
      double_chance_hd: p.doubleChanceHDConf,
      double_chance_ha: p.doubleChanceHAConf,
      double_chance_da: p.doubleChanceDAConf,
      dnb_home_confidence: p.dnbHomeConfidence,
      dnb_away_confidence: p.dnbAwayConfidence,
      odds: p.fixture.odds[0] ? {
        home_win: p.fixture.odds[0].homeOdds,
        draw: p.fixture.odds[0].drawOdds,
        away_win: p.fixture.odds[0].awayOdds,
        over25: p.fixture.odds[0].over25,
        btts_yes: p.fixture.odds[0].bttsYes,
      } : {},
    }));

    const buildRes = await fetch(`${PREDICTION_SERVICE_URL}/api/v1/accumulator/build`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        predictions: predPayloads,
        target_odds: targetOdds,
        risk_level: riskLevel,
        allowed_markets: markets,
        min_confidence: minConfidence,
        max_legs: maxLegs,
      }),
      signal: AbortSignal.timeout(15_000),
    });

    if (!buildRes.ok) throw new Error(`Build service error ${buildRes.status}`);

    const result = await buildRes.json();

    // Save to DB
    const saved = await prisma.accumulator.create({
      data: {
        userId: auth.payload.userId,
        targetOdds,
        actualOdds: result.combined_odds,
        riskLevel,
        markets,
        legs: {
          create: result.legs.map((leg: Record<string, unknown>) => ({
            fixtureId: predictions.find(p => p.fixtureId === leg.fixture_id)?.fixtureId || '',
            market: leg.market as string,
            selection: leg.selection as string,
            odds: leg.odds as number,
            confidence: leg.confidence as number,
          })).filter((l: Record<string, string>) => l.fixtureId),
        },
      },
      include: { legs: true },
    });

    return NextResponse.json({
      data: saved,
      combined_odds: result.combined_odds,
      target_reached: result.target_reached,
    });
  } catch (error) {
    console.error('[POST /api/accumulators]', error);
    return NextResponse.json({ error: 'Failed to build accumulator' }, { status: 500 });
  }
}
