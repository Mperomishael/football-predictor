// /api/admin/api-usage
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAdmin } from '@/lib/auth/jwt';

export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (auth instanceof NextResponse) return auth;

  const { searchParams } = req.nextUrl;
  const period = searchParams.get('period') || 'today';

  const now = new Date();
  let since: Date;
  switch (period) {
    case '7d':  since = new Date(now.getTime() - 7 * 86400000); break;
    case '30d': since = new Date(now.getTime() - 30 * 86400000); break;
    default:    since = new Date(now.toISOString().split('T')[0] + 'T00:00:00Z');
  }

  const logs = await prisma.apiUsageLog.findMany({
    where: { createdAt: { gte: since } },
    orderBy: { createdAt: 'desc' },
  });

  // Group by provider + endpoint
  const grouped = new Map<string, { provider: string; endpoint: string; total: number; successful: number; failed: number; totalMs: number }>();

  for (const log of logs) {
    const key = `${log.provider}:${log.endpoint}`;
    const existing = grouped.get(key) || {
      provider: log.provider,
      endpoint: log.endpoint,
      total: 0, successful: 0, failed: 0, totalMs: 0,
    };
    existing.total++;
    if (log.status >= 200 && log.status < 300) existing.successful++;
    else existing.failed++;
    existing.totalMs += log.latencyMs || 0;
    grouped.set(key, existing);
  }

  const stats = Array.from(grouped.values()).map(g => ({
    ...g,
    avgLatencyMs: g.total > 0 ? g.totalMs / g.total : 0,
  }));

  // Simulated quota (replace with real tracking)
  const quotas = [
    {
      provider: 'API-Football',
      used: logs.filter(l => l.provider === 'api-football').length,
      limit: 100,
      resetAt: new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).toISOString(),
    },
    {
      provider: 'The Odds API',
      used: logs.filter(l => l.provider === 'the-odds-api').length,
      limit: 500,
      resetAt: new Date(now.getFullYear(), now.getMonth() + 1, 1).toISOString(),
    },
  ];

  return NextResponse.json({ stats, quotas });
}
