'use client';

import { useState } from 'react';
import { Sidebar } from '@/components/layout/Sidebar';

interface SyncResult {
  date: string;
  total_finished: number;
  resolved: number;
  errors: number;
}

export default function AdminSyncPage() {
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [syncing, setSyncing] = useState(false);
  const [syncingFixtures, setSyncingFixtures] = useState(false);
  const [syncingOdds, setSyncingOdds] = useState(false);
  const [result, setResult] = useState<SyncResult | null>(null);
  const [error, setError] = useState('');
  const [log, setLog] = useState<string[]>([]);

  function addLog(msg: string) {
    setLog(l => [`[${new Date().toLocaleTimeString()}] ${msg}`, ...l.slice(0, 49)]);
  }

  async function syncFixtures() {
    setSyncingFixtures(true);
    setError('');
    addLog(`Syncing fixtures for ${date}...`);
    try {
      const res = await fetch('/api/fixtures', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      addLog(`✅ Fixtures: ${json.synced} synced, ${json.errors} errors (${json.total} total)`);
    } catch (e) {
      const msg = `❌ Fixture sync failed: ${(e as Error).message}`;
      addLog(msg);
      setError(msg);
    } finally {
      setSyncingFixtures(false);
    }
  }

  async function syncOdds() {
    setSyncingOdds(true);
    setError('');
    addLog('Syncing odds from The Odds API...');
    try {
      const res = await fetch('/api/odds', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      addLog(`✅ Odds: ${json.synced} fixtures updated (${json.matched}/${json.games} matched)`);
    } catch (e) {
      const msg = `❌ Odds sync failed: ${(e as Error).message}`;
      addLog(msg);
      setError(msg);
    } finally {
      setSyncingOdds(false);
    }
  }

  async function syncResults() {
    setSyncing(true);
    setError('');
    setResult(null);
    addLog(`Syncing results for ${date}...`);
    try {
      const res = await fetch('/api/results/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setResult(json);
      addLog(`✅ Results: ${json.resolved} predictions resolved, ${json.errors} errors`);
    } catch (e) {
      const msg = `❌ Result sync failed: ${(e as Error).message}`;
      addLog(msg);
      setError(msg);
    } finally {
      setSyncing(false);
    }
  }

  async function runFullPipeline() {
    addLog('🚀 Starting full pipeline...');
    await syncFixtures();
    await syncOdds();
    addLog('Waiting 2s before result sync...');
    await new Promise(r => setTimeout(r, 2000));
    await syncResults();
    addLog('✅ Full pipeline complete');
  }

  return (
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden', background: 'var(--bg-base)' }}>
      <Sidebar />
      <main style={{ flex: 1, overflowY: 'auto', padding: '28px' }}>
        <div style={{ maxWidth: 900, margin: '0 auto' }}>

          <div style={{ marginBottom: 28 }}>
            <h1 style={{ fontSize: 22, fontWeight: 800, marginBottom: 4 }}>🔄 Data Sync Centre</h1>
            <p style={{ color: 'var(--text-muted)', fontSize: 14 }}>
              Sync fixtures, odds, and match results. Results sync marks predictions as WON/LOST
              and updates the calibration system.
            </p>
          </div>

          {/* Date picker */}
          <div className="card" style={{ marginBottom: 20, padding: '18px 22px' }}>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 8, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              Target Date
            </div>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              <input type="date" value={date} onChange={e => setDate(e.target.value)}
                className="input" style={{ maxWidth: 200 }} />
              <button onClick={() => setDate(new Date().toISOString().split('T')[0])}
                className="btn btn-ghost" style={{ fontSize: 12 }}>
                Today
              </button>
              <button onClick={() => {
                const d = new Date(); d.setDate(d.getDate() - 1);
                setDate(d.toISOString().split('T')[0]);
              }} className="btn btn-ghost" style={{ fontSize: 12 }}>
                Yesterday
              </button>
            </div>
          </div>

          {/* Action cards */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 14, marginBottom: 20 }}>
            <ActionCard
              icon="⚽" title="Sync Fixtures"
              desc="Fetch fixtures from API-Football and upsert to database."
              loading={syncingFixtures}
              onClick={syncFixtures}
              color="var(--accent)"
            />
            <ActionCard
              icon="📊" title="Sync Odds"
              desc="Fetch latest odds from The Odds API for all markets."
              loading={syncingOdds}
              onClick={syncOdds}
              color="var(--amber)"
            />
            <ActionCard
              icon="✅" title="Sync Results"
              desc="Fetch final scores and mark predictions WON/LOST."
              loading={syncing}
              onClick={syncResults}
              color="var(--green)"
              highlight
            />
          </div>

          {/* Full pipeline */}
          <div className="card" style={{ marginBottom: 20, padding: '18px 22px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div>
                <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 4 }}>🚀 Full Pipeline</div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  Runs all three syncs in order: Fixtures → Odds → Results
                </div>
              </div>
              <button
                onClick={runFullPipeline}
                disabled={syncing || syncingFixtures || syncingOdds}
                className="btn btn-primary"
                style={{ padding: '10px 20px' }}
              >
                {(syncing || syncingFixtures || syncingOdds) ? '⏳ Running...' : '▶ Run All'}
              </button>
            </div>
          </div>

          {/* Result */}
          {result && (
            <div style={{
              background: 'var(--green-dim)',
              border: '1px solid rgba(34,212,122,0.3)',
              borderRadius: 'var(--radius)',
              padding: '14px 18px',
              marginBottom: 16,
            }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--green)', marginBottom: 8 }}>
                ✅ Result Sync Complete — {result.date}
              </div>
              <div style={{ display: 'flex', gap: 24 }}>
                {[
                  { label: 'Finished Matches', value: result.total_finished },
                  { label: 'Predictions Resolved', value: result.resolved },
                  { label: 'Errors', value: result.errors, red: result.errors > 0 },
                ].map(s => (
                  <div key={s.label}>
                    <div style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 2 }}>{s.label}</div>
                    <div style={{ fontFamily: 'var(--font-mono)', fontSize: 20, fontWeight: 800, color: s.red ? 'var(--red)' : 'var(--green)' }}>
                      {s.value}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {error && (
            <div style={{
              background: 'var(--red-dim)', border: '1px solid rgba(255,77,106,0.3)',
              borderRadius: 'var(--radius)', padding: '12px 16px',
              color: 'var(--red)', fontSize: 13, marginBottom: 16,
            }}>{error}</div>
          )}

          {/* Log */}
          <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
            <div style={{
              padding: '12px 16px', borderBottom: '1px solid var(--border)',
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            }}>
              <span style={{ fontSize: 13, fontWeight: 700 }}>📝 Activity Log</span>
              <button onClick={() => setLog([])}
                style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: 12, cursor: 'pointer' }}>
                Clear
              </button>
            </div>
            <div style={{
              padding: '12px 16px', minHeight: 120, maxHeight: 280, overflowY: 'auto',
              fontFamily: 'var(--font-mono)', fontSize: 12,
              background: '#080c14',
            }}>
              {log.length === 0 ? (
                <span style={{ color: 'var(--text-dim)' }}>No activity yet.</span>
              ) : (
                log.map((entry, i) => (
                  <div key={i} style={{
                    marginBottom: 4,
                    color: entry.includes('✅') ? 'var(--green)' :
                           entry.includes('❌') ? 'var(--red)' :
                           entry.includes('🚀') ? 'var(--accent-bright)' :
                           'var(--text-muted)',
                  }}>
                    {entry}
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Cron setup */}
          <div className="card" style={{ marginTop: 20 }}>
            <h3 style={{ fontSize: 14, fontWeight: 700, marginBottom: 12 }}>⏰ Automated Scheduling</h3>
            <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 12, lineHeight: 1.6 }}>
              Set up these cron jobs on your server to automate the full pipeline:
            </p>
            <div style={{
              background: '#080c14', borderRadius: 8, padding: '14px 16px',
              fontFamily: 'var(--font-mono)', fontSize: 11,
              border: '1px solid var(--border)', lineHeight: 2,
            }}>
              {[
                '# Sync fixtures daily at 6:00 AM UTC',
                '0 6 * * * curl -X POST https://yourdomain.com/api/fixtures -H "Authorization: Bearer $TOKEN" -d \'{"date":"$(date +%Y-%m-%d)"}\'',
                '',
                '# Sync odds every 30 minutes 8am–11pm',
                '*/30 8-23 * * * curl -X POST https://yourdomain.com/api/odds -H "Authorization: Bearer $TOKEN"',
                '',
                '# Sync results at 11:30 PM and 7:00 AM (catches late matches)',
                '30 23 * * * curl -X POST https://yourdomain.com/api/results/sync -H "Authorization: Bearer $TOKEN" -d \'{"date":"$(date +%Y-%m-%d)"}\'',
                '0 7 * * * curl -X POST https://yourdomain.com/api/results/sync -H "Authorization: Bearer $TOKEN" -d \'{"date":"$(date -d yesterday +%Y-%m-%d)"}\'',
              ].map((line, i) => (
                <div key={i} style={{ color: line.startsWith('#') ? 'var(--text-muted)' : line === '' ? '' : 'var(--accent-bright)' }}>
                  {line || ' '}
                </div>
              ))}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

function ActionCard({
  icon, title, desc, loading, onClick, color, highlight,
}: {
  icon: string; title: string; desc: string;
  loading: boolean; onClick: () => void;
  color: string; highlight?: boolean;
}) {
  return (
    <div className="card" style={{
      background: highlight ? `${color}08` : undefined,
      border: `1px solid ${highlight ? `${color}30` : 'var(--border)'}`,
    }}>
      <div style={{ fontSize: 24, marginBottom: 10 }}>{icon}</div>
      <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 5 }}>{title}</div>
      <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 14, lineHeight: 1.5 }}>{desc}</div>
      <button
        onClick={onClick}
        disabled={loading}
        style={{
          background: `${color}20`,
          border: `1px solid ${color}44`,
          color, borderRadius: 8, padding: '8px 0',
          width: '100%', fontWeight: 700, fontSize: 12, cursor: 'pointer',
          opacity: loading ? 0.6 : 1,
        }}
      >
        {loading ? '⏳ Running...' : `▶ ${title}`}
      </button>
    </div>
  );
}
