// prisma/seed.ts
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding FootIQ v2...');

  const pw = await bcrypt.hash(process.env.ADMIN_SEED_PASSWORD || 'Admin@footiq1!', 12);
  const admin = await prisma.user.upsert({
    where: { email: 'admin@footiq.ai' },
    update: {},
    create: { email: 'admin@footiq.ai', name: 'Admin', passwordHash: pw, role: 'SUPER_ADMIN' },
  });
  console.log('Admin:', admin.email);

  await prisma.predictionWeights.updateMany({ where: { isActive: true }, data: { isActive: false } });
  await prisma.predictionWeights.create({
    data: {
      recentFormWeight: 0.22, h2hWeight: 0.13, homeAwayWeight: 0.18,
      goalsTrendWeight: 0.15, oddsWeight: 0.13, injuryWeight: 0.05,
      streakWeight: 0.05, leagueReliabilityWeight: 0.09,
      isActive: true, updatedBy: admin.id,
    },
  });

  const competitions = [
    { externalId: 39, name: 'Premier League', country: 'England', season: 2024 },
    { externalId: 140, name: 'La Liga', country: 'Spain', season: 2024 },
    { externalId: 78, name: 'Bundesliga', country: 'Germany', season: 2024 },
    { externalId: 135, name: 'Serie A', country: 'Italy', season: 2024 },
    { externalId: 61, name: 'Ligue 1', country: 'France', season: 2024 },
    { externalId: 2, name: 'UEFA Champions League', country: 'Europe', season: 2024 },
    { externalId: 3, name: 'UEFA Europa League', country: 'Europe', season: 2024 },
    { externalId: 88, name: 'Eredivisie', country: 'Netherlands', season: 2024 },
    { externalId: 94, name: 'Primeira Liga', country: 'Portugal', season: 2024 },
    { externalId: 848, name: 'Conference League', country: 'Europe', season: 2024 },
  ];

  const BASELINES: Record<number, [number, number, number, number, number, number, number]> = {
    39:  [78,0.86,0.62,0.54,0.28,0.35,2.82],
    140: [75,0.83,0.57,0.50,0.27,0.33,2.65],
    78:  [80,0.89,0.68,0.59,0.26,0.30,3.10],
    135: [73,0.82,0.55,0.48,0.30,0.38,2.58],
    61:  [71,0.82,0.56,0.50,0.32,0.40,2.60],
    2:   [76,0.87,0.63,0.55,0.29,0.36,2.90],
    3:   [70,0.85,0.60,0.52,0.31,0.40,2.75],
    88:  [74,0.90,0.70,0.60,0.27,0.33,3.20],
    94:  [69,0.80,0.54,0.47,0.33,0.42,2.55],
    848: [65,0.82,0.56,0.48,0.34,0.44,2.60],
  };

  for (const comp of competitions) {
    const c = await prisma.competition.upsert({
      where: { externalId: comp.externalId },
      update: { season: comp.season },
      create: { ...comp, isBlacklisted: false },
    });
    const b = BASELINES[comp.externalId];
    if (b) {
      const [rel,o15,o25,btts,upset,variance,avgGoals] = b;
      await prisma.leagueReliability.upsert({
        where: { competitionId: c.id },
        create: {
          competitionId: c.id, season: comp.season,
          reliabilityScore: rel, predictabilityScore: rel-5, avgGoalsPerGame: avgGoals,
          over15Rate: o15, over25Rate: o25, bttsRate: btts, homeWinRate: 0.45,
          drawRate: 0.27, awayWinRate: 0.28, upsetFrequency: upset, varianceScore: variance,
        },
        update: { reliabilityScore: rel, over15Rate: o15 },
      });
    }
  }

  const markets = ['over15','over25','under45','btts','homeWin','awayWin','doubleChanceHD','doubleChanceDA','dnbHome','dnbAway','homeOver05','awayOver05'];
  const factors: Record<string,number> = { under45:1.02, over15:1.00, homeOver05:0.98, awayOver05:0.97, doubleChanceHD:1.00, doubleChanceDA:0.98, dnbHome:0.96, dnbAway:0.94, over25:0.96, btts:0.94, homeWin:0.92, awayWin:0.90 };
  for (const market of markets) {
    for (const bucket of [50,55,60,65,70,75,80,85,90]) {
      const f = factors[market] || 0.93;
      await prisma.confidenceCalibration.upsert({
        where: { market_confidenceBucket: { market, confidenceBucket: bucket } },
        create: { market, confidenceBucket: bucket, totalPredictions: 0, wonPredictions: 0, actualWinRate: (bucket/100)*f, calibrationFactor: f },
        update: {},
      });
    }
    await prisma.marketPerformance.upsert({
      where: { market },
      create: { market, totalSlips: 0, wonSlips: 0, winRate: 0, avgOdds: 0, avgConfidence: 0, roi: 0, streak: 0 },
      update: {},
    });
  }

  const configs = [
    ['safe_engine_min_confidence','78'],['balanced_engine_min_confidence','65'],['aggressive_engine_min_confidence','55'],
    ['safe_max_odds','15'],['balanced_max_odds','50'],['result_sync_enabled','true'],
  ];
  for (const [key, value] of configs) {
    await prisma.systemConfig.upsert({ where: { key }, update: { value }, create: { key, value } });
  }

  console.log('\nSeed complete!');
  console.log('Login: admin@footiq.ai / Admin@footiq1!');
}

main().catch(e => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
