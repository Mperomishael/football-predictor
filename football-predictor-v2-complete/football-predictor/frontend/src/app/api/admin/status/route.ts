// /api/admin/status
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAdmin } from '@/lib/auth/jwt';

const PS = process.env.PREDICTION_SERVICE_URL || 'http://localhost:8000';

export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (auth instanceof NextResponse) return auth;

  const today = new Date().toISOString().split('T')[0];

  const [predCount, slipCount, pendingCount, apiCount, psHealth] = await Promise.allSettled([
    prisma.prediction.count({
      where: { generatedAt: { gte: new Date(`${today}T00:00:00Z`) } },
    }),
    prisma.slip.count({
      where: { createdAt: { gte: new Date(`${today}T00:00:00Z`) } },
    }),
    prisma.predictionItem.count({ where: { status: 'PENDING' } }),
    prisma.apiUsageLog.count({
      where: { createdAt: { gte: new Date(`${today}T00:00:00Z`) } },
    }),
    fetch(`${PS}/api/v1/health`, { signal: AbortSignal.timeout(3000) })
      .then(r => r.ok ? 'ok' : 'error')
      .catch(() => 'error'),
  ]);

  const lastSync = await prisma.apiUsageLog.findFirst({
    orderBy: { createdAt: 'desc' },
    select: { createdAt: true },
  });

  return NextResponse.json({
    predictions_today: predCount.status === 'fulfilled' ? predCount.value : 0,
    slips_generated: slipCount.status === 'fulfilled' ? slipCount.value : 0,
    pending_results: pendingCount.status === 'fulfilled' ? pendingCount.value : 0,
    api_calls_today: apiCount.status === 'fulfilled' ? apiCount.value : 0,
    prediction_service_health: psHealth.status === 'fulfilled' ? psHealth.value : 'error',
    db_health: 'ok',
    last_sync: lastSync?.createdAt?.toISOString() || null,
  });
}
