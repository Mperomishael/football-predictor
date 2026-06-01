// /api/odds — sync odds from The Odds API
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/lib/auth/jwt';
import { cache, CacheKeys, TTL } from '@/lib/cache/redis';
import { fetchAllFootballOdds, getBestOdds, oddsToImpliedProbability } from '@/lib/api/the-odds-api';

// ─── GET — latest odds for a fixture ─────────────────────────

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if (auth instanceof NextResponse) return auth;

  const { searchParams } = req.nextUrl;
  const fixtureId = searchParams.get('fixtureId');

  if (!fixtureId) {
    return NextResponse.json({ error: 'fixtureId required' }, { status: 400 });
  }

  const cached = await cache.get(CacheKeys.odds(fixtureId));
  if (cached) return NextResponse.json({ data: cached });

  try {
    const odds = await prisma.fixtureOdds.findMany({
      where: { fixtureId },
      orderBy: { fetchedAt: 'desc' },
      take: 10,
    });

    await cache.set(CacheKeys.odds(fixtureId), odds, TTL.ODDS);
    return NextResponse.json({ data: odds });
  } catch (err) {
    return NextResponse.json({ error: 'Failed to fetch odds' }, { status: 500 });
  }
}

// ─── POST — sync odds from The Odds API ──────────────────────

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req);
  if (auth instanceof NextResponse) return auth;

  try {
    const games = await fetchAllFootballOdds(['h2h', 'totals', 'btts']);

    let synced = 0;
    let matched = 0;

    for (const game of games) {
      // Try to match to a fixture in DB by team names and date
      const kickoffDate = new Date(game.commence_time);
      const dateStr = kickoffDate.toISOString().split('T')[0];

      const fixture = await prisma.fixture.findFirst({
        where: {
          kickoffAt: {
            gte: new Date(`${dateStr}T00:00:00Z`),
            lt: new Date(`${dateStr}T23:59:59Z`),
          },
          homeTeam: {
            name: { contains: normalizeTeamName(game.home_team), mode: 'insensitive' },
          },
        },
        include: { homeTeam: true, awayTeam: true },
      });

      if (!fixture) continue;
      matched++;

      // Extract best odds per market
      const h2hOdds = getBestOdds(game, 'h2h');
      const totalsOdds = extractTotalsOdds(game);
      const bttsOdds = extractBttsOdds(game);

      await prisma.fixtureOdds.create({
        data: {
          fixtureId: fixture.id,
          bookmaker: 'best_available',
          market: 'MATCH_WINNER',
          homeOdds: h2hOdds[game.home_team] || null,
          drawOdds: h2hOdds['Draw'] || null,
          awayOdds: h2hOdds[game.away_team] || null,
          over15: totalsOdds.over15,
          under15: totalsOdds.under15,
          over25: totalsOdds.over25,
          under25: totalsOdds.under25,
          bttsYes: bttsOdds.yes,
          bttsNo: bttsOdds.no,
        },
      });

      // Invalidate cache
      await cache.del(CacheKeys.odds(fixture.id));
      synced++;
    }

    // Log usage
    await prisma.apiUsageLog.create({
      data: {
        provider: 'the-odds-api',
        endpoint: '/sports/*/odds',
        status: 200,
        userId: auth.payload.userId,
      },
    });

    return NextResponse.json({ games: games.length, matched, synced });
  } catch (err) {
    console.error('[POST /api/odds]', err);
    return NextResponse.json({ error: 'Odds sync failed' }, { status: 500 });
  }
}

// ─── HELPERS ─────────────────────────────────────────────────

function normalizeTeamName(name: string): string {
  return name
    .replace(/\bFC\b|\bAFC\b|\bSC\b|\bUTD\b|\bUnited\b/gi, '')
    .trim()
    .slice(0, 12);
}

function extractTotalsOdds(game: { bookmakers: Array<{ markets: Array<{ key: string; outcomes: Array<{ name: string; point?: number; price: number }> }> }> }) {
  const result = { over15: null as number | null, under15: null as number | null, over25: null as number | null, under25: null as number | null };

  for (const bookmaker of game.bookmakers) {
    const totalsMkt = bookmaker.markets.find(m => m.key === 'totals');
    if (!totalsMkt) continue;

    for (const outcome of totalsMkt.outcomes) {
      if (outcome.point === 1.5) {
        if (outcome.name === 'Over') result.over15 = outcome.price;
        if (outcome.name === 'Under') result.under15 = outcome.price;
      }
      if (outcome.point === 2.5) {
        if (outcome.name === 'Over') result.over25 = outcome.price;
        if (outcome.name === 'Under') result.under25 = outcome.price;
      }
    }
    if (result.over25) break;
  }

  return result;
}

function extractBttsOdds(game: { bookmakers: Array<{ markets: Array<{ key: string; outcomes: Array<{ name: string; price: number }> }> }> }) {
  const result = { yes: null as number | null, no: null as number | null };

  for (const bookmaker of game.bookmakers) {
    const bttsMkt = bookmaker.markets.find(m => m.key === 'btts');
    if (!bttsMkt) continue;

    for (const outcome of bttsMkt.outcomes) {
      if (outcome.name === 'Yes') result.yes = outcome.price;
      if (outcome.name === 'No') result.no = outcome.price;
    }
    if (result.yes) break;
  }

  return result;
}
