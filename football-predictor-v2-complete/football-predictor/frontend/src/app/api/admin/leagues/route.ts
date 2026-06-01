// /api/admin/leagues
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAdmin } from '@/lib/auth/jwt';

export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (auth instanceof NextResponse) return auth;

  const leagues = await prisma.competition.findMany({
    orderBy: [{ isBlacklisted: 'asc' }, { name: 'asc' }],
  });

  return NextResponse.json({ data: leagues });
}
