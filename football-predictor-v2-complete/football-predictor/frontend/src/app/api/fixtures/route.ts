// /api/fixtures — fetch and sync fixtures
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/lib/auth/jwt';
import { cache, CacheKeys, TTL } from '@/lib/cache/redis';
import {
  fetchFixturesByDate,
  fetchLiveFixtures,
  fetchFixtureStatistics,
  fetchInjuries,
  type ApiFootballFixtureResponse,
} from '@/lib/api/api-football';

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if (auth instanceof NextResponse) return auth;

  const { searchParams } = req.nextUrl;
  const date = searchParams.get('date') || new Date().toISOString().split('T')[0];
  const status = searchParams.get('status');
  const page = parseInt(searchParams.get('page') || '1');
  const limit = Math.min(parseInt(searchParams.get('limit') || '30'), 100);

  const cacheKey = status === 'LIVE' ? CacheKeys.liveFixtures() : CacheKeys.fixtures(date);
  const ttl = status === 'LIVE' ? TTL.LIVE_FIXTURES : TTL.FIXTURES;

  const cached = await cache.get(cacheKey);
  if (cached) return NextResponse.json(cached);

  try {
    const where: Record<string, unknown> = {};

    if (status === 'LIVE') {
      where.status = { in: ['LIVE', 'HT'] };
    } else {
      where.kickoffAt = {
        gte: new Date(`${date}T00:00:00Z`),
        lt: new Date(`${date}T23:59:59Z`),
      };
    }

    if (status && status !== 'LIVE') where.status = status;

    const [fixtures, total] = await Promise.all([
      prisma.fixture.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { kickoffAt: 'asc' },
        include: {
          competition: true,
          homeTeam: true,
          awayTeam: true,
          odds: { orderBy: { fetchedAt: 'desc' }, take: 2 },
          prediction: true,
          statistics: true,
          injuries: { include: { team: true }, take: 10 },
        },
      }),
      prisma.fixture.count({ where }),
    ]);

    const response = {
      data: fixtures,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };

    await cache.set(cacheKey, response, ttl);
    return NextResponse.json(response);
  } catch (error) {
    console.error('[GET /api/fixtures]', error);
    return NextResponse.json({ error: 'Failed to fetch fixtures' }, { status: 500 });
  }
}

// ─── POST — sync fixtures from API-Football for a date ───────
export async function POST(req: NextRequest) {
  const auth = await requireAuth(req);
  if (auth instanceof NextResponse) return auth;

  const body = await req.json();
  const { date, live = false } = body;

  try {
    const apiData = live
      ? await fetchLiveFixtures()
      : await fetchFixturesByDate(date || new Date().toISOString().split('T')[0]);

    let synced = 0;
    let errors = 0;

    for (const item of apiData.response) {
      try {
        const statusMap: Record<string, string> = {
          'NS': 'SCHEDULED', 'TBD': 'SCHEDULED',
          '1H': 'LIVE', '2H': 'LIVE', 'ET': 'LIVE', 'P': 'LIVE',
          'HT': 'HT',
          'FT': 'FINISHED', 'AET': 'FINISHED', 'PEN': 'FINISHED',
          'PST': 'POSTPONED', 'CANC': 'CANCELLED', 'ABD': 'ABANDONED',
          'SUSP': 'CANCELLED',
        };

        // Upsert competition
        const competition = await prisma.competition.upsert({
          where: { externalId: item.league.id },
          create: {
            externalId: item.league.id,
            name: item.league.name,
            country: item.league.country,
            logo: item.league.logo,
            season: item.league.season,
          },
          update: {
            name: item.league.name,
            logo: item.league.logo,
            season: item.league.season,
          },
        });

        // Upsert home team
        const homeTeam = await prisma.team.upsert({
          where: { externalId: item.teams.home.id },
          create: {
            externalId: item.teams.home.id,
            name: item.teams.home.name,
            logo: item.teams.home.logo,
          },
          update: { name: item.teams.home.name, logo: item.teams.home.logo },
        });

        // Upsert away team
        const awayTeam = await prisma.team.upsert({
          where: { externalId: item.teams.away.id },
          create: {
            externalId: item.teams.away.id,
            name: item.teams.away.name,
            logo: item.teams.away.logo,
          },
          update: { name: item.teams.away.name, logo: item.teams.away.logo },
        });

        const fixtureStatus = statusMap[item.fixture.status.short] || 'SCHEDULED';

        // Upsert fixture
        await prisma.fixture.upsert({
          where: { externalId: item.fixture.id },
          create: {
            externalId: item.fixture.id,
            competitionId: competition.id,
            homeTeamId: homeTeam.id,
            awayTeamId: awayTeam.id,
            kickoffAt: new Date(item.fixture.date),
            status: fixtureStatus as never,
            homeScore: item.goals.home,
            awayScore: item.goals.away,
            htHomeScore: item.score.halftime.home,
            htAwayScore: item.score.halftime.away,
            venue: item.fixture.venue?.name,
            referee: item.fixture.referee,
            round: item.league.round,
          },
          update: {
            status: fixtureStatus as never,
            homeScore: item.goals.home,
            awayScore: item.goals.away,
            htHomeScore: item.score.halftime.home,
            htAwayScore: item.score.halftime.away,
          },
        });

        synced++;
      } catch (err) {
        console.error(`Failed to sync fixture ${item.fixture.id}:`, err);
        errors++;
      }
    }

    // Invalidate fixture cache
    await cache.del(CacheKeys.fixtures(date || new Date().toISOString().split('T')[0]));

    // Log API usage
    await prisma.apiUsageLog.create({
      data: {
        provider: 'api-football',
        endpoint: live ? '/fixtures?live=all' : `/fixtures?date=${date}`,
        status: 200,
        userId: auth.payload.userId,
      },
    });

    return NextResponse.json({ synced, errors, total: apiData.response.length });
  } catch (error) {
    console.error('[POST /api/fixtures]', error);
    return NextResponse.json({ error: 'Sync failed' }, { status: 500 });
  }
}
