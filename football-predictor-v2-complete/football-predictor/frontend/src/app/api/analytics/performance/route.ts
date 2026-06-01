// /api/analytics/performance
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/lib/auth/jwt';
import { cache } from '@/lib/cache/redis';

const PS = process.env.PREDICTION_SERVICE_URL || 'http://localhost:8000';

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if (auth instanceof NextResponse) return auth;

  const { searchParams } = req.nextUrl;
  const range = searchParams.get('range') || '30d';

  const cacheKey = `analytics:performance:${range}`;
  const cached = await cache.get(cacheKey);
  if (cached) return NextResponse.json(cached);

  const days = range === '7d' ? 7 : range === '90d' ? 90 : 30;
  const since = new Date(Date.now() - days * 86_400_000);

  try {
    // Get all resolved prediction items
    const items = await prisma.predictionItem.findMany({
      where: {
        status: { in: ['WON', 'LOST'] },
        resolvedAt: { gte: since },
      },
      select: { market: true, status: true, odds: true, confidence: true },
    });

    // Market performance
    const marketMap = new Map<string, { total: number; won: number; totalOdds: number }>();
    for (const item of items) {
      const existing = marketMap.get(item.market) || { total: 0, won: 0, totalOdds: 0 };
      existing.total++;
      if (item.status === 'WON') existing.won++;
      existing.totalOdds += item.odds;
      marketMap.set(item.market, existing);
    }

    const markets = Array.from(marketMap.entries()).map(([market, data]) => {
      const winRate = data.total > 0 ? (data.won / data.total) * 100 : 0;
      const avgOdds = data.total > 0 ? data.totalOdds / data.total : 0;
      const totalReturn = items
        .filter(i => i.market === market && i.status === 'WON')
        .reduce((s, i) => s + i.odds, 0);
      const roi = data.total > 0 ? ((totalReturn - data.total) / data.total) * 100 : 0;
      return { market, total: data.total, won: data.won, win_rate: Math.round(winRate * 10) / 10, avg_odds: Math.round(avgOdds * 100) / 100, roi: Math.round(roi * 10) / 10 };
    });

    // Confidence calibration from DB
    const calibrationRecords = await prisma.confidenceCalibration.findMany({
      orderBy: [{ market: 'asc' }, { confidenceBucket: 'asc' }],
    });

    const calibration: Record<string, unknown[]> = {};
    for (const rec of calibrationRecords) {
      if (!calibration[rec.market]) calibration[rec.market] = [];
      calibration[rec.market].push({
        bucket: rec.confidenceBucket,
        total: rec.totalPredictions,
        won: rec.wonPredictions,
        actual_win_rate: Math.round(rec.actualWinRate * 1000) / 10,
        calibration_error: Math.round((rec.confidenceBucket - rec.actualWinRate * 100) * 10) / 10,
      });
    }

    // If no calibration data, call prediction service for defaults
    if (!calibrationRecords.length) {
      try {
        const psRes = await fetch(`${PS}/api/v1/analytics/calibrate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            history: items.map(i => ({
              market: i.market,
              confidence: i.confidence,
              won: i.status === 'WON',
              odds: i.odds,
            })),
          }),
          signal: AbortSignal.timeout(8000),
        });
        if (psRes.ok) {
          const psJson = await psRes.json();
          Object.assign(calibration, psJson.calibration || {});
        }
      } catch { /* ignore */ }
    }

    const response = { markets, calibration };
    await cache.set(cacheKey, response, 1800); // 30min
    return NextResponse.json(response);
  } catch (err) {
    console.error('[GET /api/analytics/performance]', err);
    return NextResponse.json({ error: 'Failed' }, { status: 500 });
  }
}
