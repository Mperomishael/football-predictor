// /api/history — prediction item history with win/loss
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/lib/auth/jwt';

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if (auth instanceof NextResponse) return auth;

  const { searchParams } = req.nextUrl;
  const range  = searchParams.get('range')  || '30d';
  const status = searchParams.get('status') || '';
  const market = searchParams.get('market') || '';
  const page   = parseInt(searchParams.get('page') || '1');
  const limit  = Math.min(parseInt(searchParams.get('limit') || '50'), 100);

  const daysMap: Record<string, number> = { '7d': 7, '30d': 30, '90d': 90 };
  const days = daysMap[range] || 30;
  const since = new Date(Date.now() - days * 86_400_000);

  const where: Record<string, unknown> = {
    fixture: { kickoffAt: { gte: since } },
  };
  if (status) where.status = status;
  if (market) where.market = market;

  const [items, total] = await Promise.all([
    prisma.predictionItem.findMany({
      where,
      orderBy: { fixture: { kickoffAt: 'desc' } },
      skip: (page - 1) * limit,
      take: limit,
      include: {
        fixture: {
          include: {
            homeTeam: { select: { name: true, logo: true } },
            awayTeam: { select: { name: true, logo: true } },
            competition: { select: { name: true, logo: true } },
          },
        },
      },
    }),
    prisma.predictionItem.count({ where }),
  ]);

  // Summary stats
  const allItems = await prisma.predictionItem.findMany({
    where: { fixture: { kickoffAt: { gte: since } } },
    select: { status: true, odds: true, confidence: true },
  });

  const wonItems  = allItems.filter(i => i.status === 'WON');
  const lostItems = allItems.filter(i => i.status === 'LOST');
  const resolved  = wonItems.length + lostItems.length;
  const winRate   = resolved > 0 ? (wonItems.length / resolved) * 100 : 0;
  const avgOdds   = allItems.length > 0 ? allItems.reduce((s, i) => s + i.odds, 0) / allItems.length : 0;

  // ROI estimate (assuming unit stakes)
  const totalStake  = resolved;
  const totalReturn = wonItems.reduce((s, i) => s + i.odds, 0);
  const roi = totalStake > 0 ? ((totalReturn - totalStake) / totalStake) * 100 : 0;

  return NextResponse.json({
    data: items,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    summary: {
      total: allItems.length,
      won: wonItems.length,
      lost: lostItems.length,
      pending: allItems.filter(i => i.status === 'PENDING').length,
      winRate: Math.round(winRate * 10) / 10,
      avgOdds: Math.round(avgOdds * 100) / 100,
      roi: Math.round(roi * 10) / 10,
    },
  });
}
