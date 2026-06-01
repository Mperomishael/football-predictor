// /api/admin/leagues/[id]
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAdmin } from '@/lib/auth/jwt';
import { cache } from '@/lib/cache/redis';

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin(req);
  if (auth instanceof NextResponse) return auth;

  const { id } = await params;
  const body = await req.json();
  const { isBlacklisted } = body;

  if (typeof isBlacklisted !== 'boolean') {
    return NextResponse.json({ error: 'isBlacklisted must be boolean' }, { status: 400 });
  }

  const updated = await prisma.competition.update({
    where: { id },
    data: { isBlacklisted },
  });

  // Invalidate predictions/fixtures for this league
  await cache.invalidatePattern('predictions:*');
  await cache.invalidatePattern('fixtures:*');

  return NextResponse.json({ data: updated });
}
