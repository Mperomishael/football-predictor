// /api/admin/weights
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAdmin } from '@/lib/auth/jwt';
import { cache } from '@/lib/cache/redis';

export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (auth instanceof NextResponse) return auth;

  const [active, history] = await Promise.all([
    prisma.predictionWeights.findFirst({ where: { isActive: true } }),
    prisma.predictionWeights.findMany({ orderBy: { updatedAt: 'desc' }, take: 10 }),
  ]);

  return NextResponse.json({ data: active, history });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (auth instanceof NextResponse) return auth;

  const body = await req.json();
  const {
    recentFormWeight, h2hWeight, homeAwayWeight,
    goalsTrendWeight, oddsWeight, injuryWeight, streakWeight,
  } = body;

  const total = recentFormWeight + h2hWeight + homeAwayWeight +
    goalsTrendWeight + oddsWeight + injuryWeight + streakWeight;

  if (Math.abs(total - 1.0) > 0.01) {
    return NextResponse.json({ error: 'Weights must sum to 1.0' }, { status: 400 });
  }

  // Deactivate old
  await prisma.predictionWeights.updateMany({ where: { isActive: true }, data: { isActive: false } });

  // Create new
  const weights = await prisma.predictionWeights.create({
    data: {
      recentFormWeight, h2hWeight, homeAwayWeight,
      goalsTrendWeight, oddsWeight, injuryWeight, streakWeight,
      isActive: true,
      updatedBy: auth.payload.userId,
    },
  });

  // Invalidate prediction cache so new weights apply
  await cache.invalidatePattern('prediction:*');
  await cache.invalidatePattern('predictions:*');

  return NextResponse.json({ data: weights });
}
