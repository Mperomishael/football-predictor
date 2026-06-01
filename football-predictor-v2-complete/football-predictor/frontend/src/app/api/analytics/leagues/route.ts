// /api/analytics/leagues — league reliability scores
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/lib/auth/jwt';
import { cache } from '@/lib/cache/redis';

const PS = process.env.PREDICTION_SERVICE_URL || 'http://localhost:8000';

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if (auth instanceof NextResponse) return auth;

  const cacheKey = 'analytics:leagues';
  const cached = await cache.get(cacheKey);
  if (cached) return NextResponse.json({ data: cached });

  try {
    // Get from prediction service (uses baseline + DB live stats)
    const res = await fetch(`${PS}/api/v1/analytics/leagues`, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`Prediction service: ${res.status}`);

    const json = await res.json();

    // Merge with DB reliability records if available
    const dbScores = await prisma.leagueReliability.findMany({
      include: { competition: true },
    });

    const merged = json.leagues.map((l: Record<string, unknown>) => {
      const db = dbScores.find(d => d.competition.externalId === l.external_id);
      if (db) {
        return {
          ...l,
          reliability_score: db.reliabilityScore,
          over15_rate: (db.over15Rate * 100).toFixed(1),
          over25_rate: (db.over25Rate * 100).toFixed(1),
          btts_rate:   (db.bttsRate * 100).toFixed(1),
          upset_frequency: (db.upsetFrequency * 100).toFixed(1),
          total_matches: db.totalMatches,
        };
      }
      return l;
    });

    await cache.set(cacheKey, merged, 3600); // 1hr
    return NextResponse.json({ data: merged });
  } catch (err) {
    console.error('[GET /api/analytics/leagues]', err);
    return NextResponse.json({ error: 'Failed to fetch league data' }, { status: 500 });
  }
}
