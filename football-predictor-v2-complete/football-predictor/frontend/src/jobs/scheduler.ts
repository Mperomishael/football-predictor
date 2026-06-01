// ============================================================
// BACKGROUND JOB SCHEDULER
// Run with: npx tsx src/jobs/scheduler.ts
// Or deploy as a separate process / cron
// ============================================================

import cron from 'node-cron';

const BASE_URL = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
const SERVICE_TOKEN = process.env.SERVICE_TOKEN || '';

const headers = {
  'Content-Type': 'application/json',
  Authorization: `Bearer ${SERVICE_TOKEN}`,
};

function log(msg: string) {
  console.log(`[${new Date().toISOString()}] ${msg}`);
}

async function post(path: string, body: object) {
  try {
    const res = await fetch(`${BASE_URL}${path}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(60_000),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
    return json;
  } catch (err) {
    log(`❌ ${path} failed: ${(err as Error).message}`);
    return null;
  }
}

// ─── JOB: Sync today's fixtures (6:00 AM UTC) ────────────────
cron.schedule('0 6 * * *', async () => {
  const date = new Date().toISOString().split('T')[0];
  log(`📅 Syncing fixtures for ${date}`);
  const result = await post('/api/fixtures', { date });
  if (result) log(`✅ Fixtures: ${result.synced} synced`);
}, { timezone: 'UTC' });

// ─── JOB: Sync odds every 30 min (8am–11pm) ─────────────────
cron.schedule('*/30 8-23 * * *', async () => {
  log('💰 Syncing odds...');
  const result = await post('/api/odds', {});
  if (result) log(`✅ Odds: ${result.synced} fixtures updated`);
}, { timezone: 'UTC' });

// ─── JOB: Sync tomorrow's fixtures (10:00 PM) ────────────────
cron.schedule('0 22 * * *', async () => {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  const date = d.toISOString().split('T')[0];
  log(`📅 Pre-fetching tomorrow's fixtures: ${date}`);
  await post('/api/fixtures', { date });
}, { timezone: 'UTC' });

// ─── JOB: Sync results (11:30 PM for today) ──────────────────
cron.schedule('30 23 * * *', async () => {
  const date = new Date().toISOString().split('T')[0];
  log(`✅ Syncing results for ${date}`);
  const result = await post('/api/results/sync', { date });
  if (result) log(`✅ Results: ${result.resolved} resolved`);
}, { timezone: 'UTC' });

// ─── JOB: Sync yesterday's results (7:00 AM catch-up) ────────
cron.schedule('0 7 * * *', async () => {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  const date = d.toISOString().split('T')[0];
  log(`🔁 Late result sync for ${date}`);
  await post('/api/results/sync', { date });
}, { timezone: 'UTC' });

// ─── JOB: Live fixture updates every 2 min during match hours ─
cron.schedule('*/2 14-23 * * *', async () => {
  log('🔴 Syncing live fixtures...');
  await post('/api/fixtures', { live: true });
}, { timezone: 'UTC' });

log('🕐 FootIQ Scheduler started. Jobs registered:');
log('   - Fixture sync: 6:00 AM UTC daily');
log('   - Odds sync:    every 30min, 8am–11pm UTC');
log('   - Result sync:  11:30 PM + 7:00 AM UTC daily');
log('   - Live sync:    every 2min, 2pm–11pm UTC');
