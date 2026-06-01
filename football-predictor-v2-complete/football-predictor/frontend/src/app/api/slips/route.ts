// ============================================================
// /api/slips — Generate diversified slips + save to DB
// ============================================================

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAuth, rateLimit } from '@/lib/auth/jwt';
import { cache } from '@/lib/cache/redis';

const PS = process.env.PREDICTION_SERVICE_URL || 'http://localhost:8000';

// ─── GET — user's slip sessions ──────────────────────────────

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if (auth instanceof NextResponse) return auth;

  const sessions = await prisma.slipSession.findMany({
    where: { userId: auth.payload.userId },
    orderBy: { generatedAt: 'desc' },
    take: 20,
    include: {
      slips: {
        include: { items: { include: { fixture: { include: { homeTeam: true, awayTeam: true } } } } },
        orderBy: { slipIndex: 'asc' },
      },
    },
  });

  return NextResponse.json({ data: sessions });
}

// ─── POST — generate new diversified slips ────────────────────

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req);
  if (auth instanceof NextResponse) return auth;

  const rl = rateLimit(`slips:${auth.payload.userId}`, 15, 60_000);
  if (!rl.success) return NextResponse.json({ error: 'Rate limit exceeded' }, { status: 429 });

  const body = await req.json();
  const {
    targetOdds, engineMode = 'SAFE', numSlips = 5,
    allowedMarkets = [], excludedLeagues = [],
    minConfidence, maxLegs, date,
  } = body;

  if (!targetOdds) return NextResponse.json({ error: 'targetOdds required' }, { status: 400 });

  try {
    const queryDate = date || new Date().toISOString().split('T')[0];

    // Load predictions for the day with full odds
    const predictions = await prisma.prediction.findMany({
      where: {
        fixture: {
          kickoffAt: {
            gte: new Date(`${queryDate}T00:00:00Z`),
            lt:  new Date(`${queryDate}T23:59:59Z`),
          },
          status: 'SCHEDULED',
          competition: { isBlacklisted: false },
        },
      },
      include: {
        fixture: {
          include: {
            homeTeam: true, awayTeam: true,
            competition: true,
            odds: { orderBy: { fetchedAt: 'desc' }, take: 1 },
          },
        },
      },
    });

    if (!predictions.length) {
      return NextResponse.json({
        error: 'No predictions available for this date. Sync fixtures first.',
        slips: [],
      });
    }

    // Shape for prediction service
    const payloads = predictions.map(p => ({
      fixture_id: p.fixtureId,
      home_team: p.fixture.homeTeam.name,
      away_team: p.fixture.awayTeam.name,
      league_external_id: p.fixture.competition.externalId,
      league_name: p.fixture.competition.name,
      over15_confidence: p.over15Confidence,
      over25_confidence: p.over25Confidence,
      over35_confidence: p.over35Confidence,
      under45_confidence: p.under45Confidence,
      btts_confidence: p.bttsConfidence,
      home_win_confidence: p.homeWinConfidence,
      away_win_confidence: p.awayWinConfidence,
      draw_confidence: p.drawConfidence,
      double_chance_hd: p.doubleChanceHDConf,
      double_chance_da: p.doubleChanceDAConf,
      double_chance_ha: p.doubleChanceHAConf,
      dnb_home_confidence: p.dnbHomeConfidence,
      dnb_away_confidence: p.dnbAwayConfidence,
      home_over05_conf: p.homeOver05Conf,
      away_over05_conf: p.awayOver05Conf,
      odds: p.fixture.odds[0] ? {
        home_win: p.fixture.odds[0].homeOdds,
        draw: p.fixture.odds[0].drawOdds,
        away_win: p.fixture.odds[0].awayOdds,
        over15: p.fixture.odds[0].over15,
        over25: p.fixture.odds[0].over25,
        under45: p.fixture.odds[0].under45,
        btts_yes: p.fixture.odds[0].bttsYes,
        dc_home: p.fixture.odds[0].dcHome,
        dc_away: p.fixture.odds[0].dcAway,
        dc_ha: p.fixture.odds[0].dcHa,
        dnb_home: p.fixture.odds[0].dnbHome,
        dnb_away: p.fixture.odds[0].dnbAway,
      } : {},
    }));

    // Call prediction service
    const res = await fetch(`${PS}/api/v1/slips/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        predictions: payloads,
        target_odds: targetOdds,
        engine_mode: engineMode,
        num_slips: numSlips,
        allowed_markets: allowedMarkets,
        excluded_leagues: excludedLeagues,
        min_confidence: minConfidence,
        max_legs: maxLegs,
      }),
      signal: AbortSignal.timeout(30_000),
    });

    if (!res.ok) throw new Error(`Prediction service: ${res.status}`);
    const result = await res.json();

    // Save session + slips to DB
    const session = await prisma.slipSession.create({
      data: {
        userId: auth.payload.userId,
        engineMode: engineMode as never,
        targetOdds,
        numSlipsReq: numSlips,
        minConfidence: minConfidence || (engineMode === 'SAFE' ? 78 : engineMode === 'BALANCED' ? 65 : 55),
        allowedMarkets: allowedMarkets,
        excludedLeagues: excludedLeagues,
        safetyWarning: result.validation?.warnings?.[0] || null,
        slips: {
          create: result.slips.map((slip: Record<string, unknown>) => ({
            slipIndex: slip.slip_index as number,
            combinedOdds: slip.combined_odds as number,
            targetOdds,
            targetReached: slip.target_reached as boolean,
            safetyScore: slip.safety_score as number,
            diversityScore: slip.diversity_score as number,
            engineMode: engineMode as never,
            items: {
              create: (slip.legs as Array<Record<string, unknown>>).map(leg => {
                const pred = predictions.find(p => p.fixtureId === leg.fixture_id);
                return {
                  predictionId: pred?.id || predictions[0].id,
                  fixtureId: leg.fixture_id as string,
                  market: leg.market as string,
                  selection: leg.selection as string,
                  odds: leg.odds as number,
                  confidence: leg.confidence as number,
                  reasoning: leg.reasoning as string || null,
                };
              }),
            },
          })),
        },
      },
      include: {
        slips: {
          include: { items: { include: { fixture: { include: { homeTeam: true, awayTeam: true } } } } },
        },
      },
    });

    return NextResponse.json({
      data: session,
      slips: result.slips,
      session_diversity_score: result.session_diversity_score,
      validation: result.validation,
      total_generated: result.total_generated,
    });
  } catch (err) {
    console.error('[POST /api/slips]', err);
    return NextResponse.json({ error: 'Slip generation failed' }, { status: 500 });
  }
}
