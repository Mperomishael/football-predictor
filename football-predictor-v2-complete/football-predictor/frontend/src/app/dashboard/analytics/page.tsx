'use client';

import { useState, useEffect } from 'react';
import { Sidebar } from '@/components/layout/Sidebar';

interface AccuracyStat {
  market: string;
  total: number;
  correct: number;
  accuracy: number;
}

interface DailyVolume {
  date: string;
  predictions: number;
  correct: number;
}

export default function AnalyticsPage() {
  const [accuracy, setAccuracy] = useState<AccuracyStat[]>([]);
  const [daily, setDaily] = useState<DailyVolume[]>([]);
  const [loading, setLoading] = useState(true);
  const [range, setRange] = useState<'7d' | '30d' | '90d'>('30d');

  useEffect(() => { fetchAnalytics(); }, [range]);

  async function fetchAnalytics() {
    setLoading(true);
    try {
      const res = await fetch(`/api/analytics?range=${range}`);
      const json = await res.json();
      setAccuracy(json.accuracy || mockAccuracy);
      setDaily(json.daily || mockDaily);
    } catch {
      setAccuracy(mockAccuracy);
      setDaily(mockDaily);
    } finally {
      setLoading(false);
    }
  }

  const overallAccuracy = accuracy.length
    ? accuracy.reduce((s, a) => s + a.accuracy, 0) / accuracy.length
    : 0;

  return (
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden', background: 'var(--bg-base)' }}>
      <Sidebar />
      <main style={{ flex: 1, overflowY: 'auto', padding: '28px' }}>
        <div style={{ maxWidth: 1100, margin: '0 auto' }}>

          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 28 }}>
            <div>
              <h1 style={{ fontSize: 22, fontWeight: 800, marginBottom: 4 }}>📊 Analytics</h1>
              <p style={{ color: 'var(--text-muted)', fontSize: 14 }}>
                Prediction accuracy and performance over time.
              </p>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              {(['7d', '30d', '90d'] as const).map(r => (
                <button
                  key={r}
                  onClick={() => setRange(r)}
                  style={{
                    background: range === r ? 'rgba(79,127,255,0.15)' : 'var(--bg-elevated)',
                    border: `1px solid ${range === r ? 'var(--accent)' : 'var(--border)'}`,
                    color: range === r ? 'var(--accent-bright)' : 'var(--text-muted)',
                    borderRadius: 8, padding: '7px 14px',
                    fontSize: 13, fontWeight: 600, cursor: 'pointer',
                  }}
                >{r}</button>
              ))}
            </div>
          </div>

          {/* Overall accuracy */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14, marginBottom: 24 }}>
            {[
              { label: 'Overall Accuracy', value: `${overallAccuracy.toFixed(1)}%`, color: 'var(--green)' },
              { label: 'Total Predictions', value: accuracy.reduce((s, a) => s + a.total, 0), color: 'var(--accent)' },
              { label: 'Correct Picks', value: accuracy.reduce((s, a) => s + a.correct, 0), color: 'var(--purple)' },
              { label: 'Best Market', value: accuracy.sort((a, b) => b.accuracy - a.accuracy)[0]?.market || '—', color: 'var(--amber)' },
            ].map(s => (
              <div key={s.label} className="card" style={{ padding: '16px 20px' }}>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 5 }}>{s.label}</div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: 22, fontWeight: 800, color: s.color }}>
                  {loading ? <span className="skeleton" style={{ display: 'inline-block', width: 60, height: 28 }} /> : s.value}
                </div>
              </div>
            ))}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
            {/* Market accuracy */}
            <div className="card">
              <h3 style={{ fontSize: 15, fontWeight: 700, marginBottom: 18 }}>Accuracy by Market</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {loading
                  ? [...Array(6)].map((_, i) => <div key={i} className="skeleton" style={{ height: 44 }} />)
                  : accuracy.sort((a, b) => b.accuracy - a.accuracy).map(stat => (
                      <MarketAccuracyRow key={stat.market} stat={stat} />
                    ))
                }
              </div>
            </div>

            {/* Daily volume chart */}
            <div className="card">
              <h3 style={{ fontSize: 15, fontWeight: 700, marginBottom: 18 }}>Daily Performance</h3>
              {loading
                ? <div className="skeleton" style={{ height: 280 }} />
                : <MiniBarChart data={daily} />
              }
            </div>
          </div>

          {/* Confidence distribution */}
          <div className="card" style={{ marginTop: 20 }}>
            <h3 style={{ fontSize: 15, fontWeight: 700, marginBottom: 18 }}>Confidence Distribution</h3>
            <ConfidenceDistribution />
          </div>
        </div>
      </main>
    </div>
  );
}

function MarketAccuracyRow({ stat }: { stat: AccuracyStat }) {
  const color = stat.accuracy >= 70 ? 'var(--green)' : stat.accuracy >= 55 ? 'var(--amber)' : 'var(--red)';
  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 5 }}>
        <div style={{ display: 'flex', align: 'center', gap: 8 }}>
          <span style={{ fontSize: 13, fontWeight: 600 }}>{stat.market}</span>
          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{stat.correct}/{stat.total}</span>
        </div>
        <span style={{ fontFamily: 'var(--font-mono)', fontSize: 13, fontWeight: 700, color }}>
          {stat.accuracy.toFixed(1)}%
        </span>
      </div>
      <div className="stat-bar">
        <div className="stat-bar-fill" style={{ width: `${stat.accuracy}%`, background: color }} />
      </div>
    </div>
  );
}

function MiniBarChart({ data }: { data: DailyVolume[] }) {
  const maxVal = Math.max(...data.map(d => d.predictions), 1);
  const last14 = data.slice(-14);

  return (
    <div style={{ height: 200, display: 'flex', alignItems: 'flex-end', gap: 6 }}>
      {last14.map((d, i) => {
        const heightPct = (d.predictions / maxVal) * 100;
        const accuracyPct = d.predictions > 0 ? (d.correct / d.predictions) * 100 : 0;
        return (
          <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
            <div style={{ width: '100%', height: `${heightPct}%`, minHeight: 4, position: 'relative', display: 'flex', alignItems: 'flex-end' }}>
              <div style={{
                width: '100%', height: `${heightPct}%`, minHeight: 4,
                background: `linear-gradient(180deg, var(--accent) 0%, rgba(79,127,255,0.4) 100%)`,
                borderRadius: '3px 3px 0 0',
                position: 'relative',
              }}>
                <div style={{
                  position: 'absolute', bottom: 0, left: 0, right: 0,
                  height: `${accuracyPct}%`,
                  background: 'var(--green)',
                  opacity: 0.5,
                  borderRadius: '3px 3px 0 0',
                }} />
              </div>
            </div>
            <span style={{ fontSize: 9, color: 'var(--text-dim)', transform: 'rotate(-45deg)', whiteSpace: 'nowrap' }}>
              {new Date(d.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function ConfidenceDistribution() {
  const buckets = [
    { range: '50–55%', count: 42, accuracy: 54 },
    { range: '55–60%', count: 67, accuracy: 58 },
    { range: '60–65%', count: 89, accuracy: 63 },
    { range: '65–70%', count: 73, accuracy: 68 },
    { range: '70–75%', count: 55, accuracy: 71 },
    { range: '75–80%', count: 38, accuracy: 76 },
    { range: '80%+', count: 21, accuracy: 82 },
  ];
  const maxCount = Math.max(...buckets.map(b => b.count));
  return (
    <div style={{ display: 'flex', gap: 12, alignItems: 'flex-end', height: 180 }}>
      {buckets.map(b => {
        const h = (b.count / maxCount) * 100;
        const color = b.accuracy >= 75 ? 'var(--green)' : b.accuracy >= 65 ? 'var(--accent)' : 'var(--amber)';
        return (
          <div key={b.range} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, height: '100%', justifyContent: 'flex-end' }}>
            <div style={{ fontSize: 10, color, fontFamily: 'var(--font-mono)', fontWeight: 700 }}>{b.accuracy}%</div>
            <div style={{
              width: '100%', height: `${h}%`, minHeight: 8,
              background: `linear-gradient(180deg, ${color} 0%, ${color}44 100%)`,
              borderRadius: '4px 4px 0 0',
            }} />
            <div style={{ fontSize: 10, color: 'var(--text-muted)', textAlign: 'center' }}>{b.range}</div>
            <div style={{ fontSize: 10, color: 'var(--text-dim)' }}>{b.count}</div>
          </div>
        );
      })}
    </div>
  );
}

// ─── MOCK DATA (replaced by real API data) ───────────────────

const mockAccuracy: AccuracyStat[] = [
  { market: 'Over 2.5 Goals', total: 120, correct: 84, accuracy: 70.0 },
  { market: 'BTTS Yes', total: 98, correct: 65, accuracy: 66.3 },
  { market: 'Home Win', total: 145, correct: 91, accuracy: 62.8 },
  { market: 'Over 1.5 Goals', total: 88, correct: 72, accuracy: 81.8 },
  { market: 'Away Win', total: 76, correct: 43, accuracy: 56.6 },
  { market: 'Double Chance H/D', total: 60, correct: 48, accuracy: 80.0 },
  { market: 'Draw', total: 50, correct: 16, accuracy: 32.0 },
];

const mockDaily: DailyVolume[] = Array.from({ length: 30 }, (_, i) => {
  const d = new Date();
  d.setDate(d.getDate() - (29 - i));
  const predictions = Math.floor(Math.random() * 20) + 5;
  return {
    date: d.toISOString().split('T')[0],
    predictions,
    correct: Math.floor(predictions * (0.55 + Math.random() * 0.25)),
  };
});
