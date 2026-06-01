'use client';

import { useState, useEffect } from 'react';
import { Sidebar } from '@/components/layout/Sidebar';

interface MarketStat {
  market: string;
  total: number;
  won: number;
  win_rate: number;
  avg_odds: number;
  roi: number;
}

interface CalibrationBucket {
  bucket: number;
  total: number;
  won: number;
  actual_win_rate: number;
  calibration_error: number;
}

interface CalibrationData {
  [market: string]: CalibrationBucket[];
}

const MARKET_LABELS: Record<string, string> = {
  over15: 'Over 1.5', over25: 'Over 2.5', under45: 'Under 4.5',
  btts: 'BTTS', homeWin: 'Home Win', awayWin: 'Away Win',
  doubleChanceHD: 'H or D', doubleChanceDA: 'D or A',
  dnbHome: 'DNB Home', dnbAway: 'DNB Away',
  homeOver05: 'Home 0.5+', awayOver05: 'Away 0.5+',
};

export default function PerformancePage() {
  const [markets, setMarkets] = useState<MarketStat[]>([]);
  const [calibration, setCalibration] = useState<CalibrationData>({});
  const [loading, setLoading] = useState(true);
  const [range, setRange] = useState<'7d' | '30d' | '90d'>('30d');
  const [activeCalMkt, setActiveCalMkt] = useState('over25');

  useEffect(() => { fetchAnalytics(); }, [range]);

  async function fetchAnalytics() {
    setLoading(true);
    try {
      const res = await fetch(`/api/analytics/performance?range=${range}`);
      const json = await res.json();
      setMarkets(json.markets || []);
      setCalibration(json.calibration || {});
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  }

  const calData = calibration[activeCalMkt] || [];
  const overallWR = markets.length > 0 ? markets.reduce((s, m) => s + m.win_rate, 0) / markets.length : 0;
  const bestMarket = markets.sort((a, b) => b.win_rate - a.win_rate)[0];
  const bestROI = markets.sort((a, b) => b.roi - a.roi)[0];

  return (
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden', background: 'var(--bg-base)' }}>
      <Sidebar />
      <main style={{ flex: 1, overflowY: 'auto', padding: '28px' }}>
        <div style={{ maxWidth: 1100, margin: '0 auto' }}>

          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 24 }}>
            <div>
              <h1 style={{ fontSize: 22, fontWeight: 800, marginBottom: 4 }}>🧠 Self-Learning Analytics</h1>
              <p style={{ color: 'var(--text-muted)', fontSize: 14 }}>
                System learns from historical outcomes to calibrate confidence and improve market selection.
              </p>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              {(['7d', '30d', '90d'] as const).map(r => (
                <button key={r} onClick={() => setRange(r)}
                  style={{
                    background: range === r ? 'rgba(79,127,255,0.15)' : 'var(--bg-elevated)',
                    border: `1px solid ${range === r ? 'var(--accent)' : 'var(--border)'}`,
                    color: range === r ? 'var(--accent-bright)' : 'var(--text-muted)',
                    borderRadius: 8, padding: '7px 14px', fontSize: 13, fontWeight: 600, cursor: 'pointer',
                  }}
                >{r}</button>
              ))}
            </div>
          </div>

          {/* Top stats */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14, marginBottom: 24 }}>
            {[
              { label: 'Overall Win Rate', value: `${overallWR.toFixed(1)}%`, color: overallWR >= 60 ? 'var(--green)' : 'var(--amber)', icon: '🎯' },
              { label: 'Best Market', value: bestMarket ? MARKET_LABELS[bestMarket.market] || bestMarket.market : '—', color: 'var(--green)', icon: '🏆' },
              { label: 'Best ROI Market', value: bestROI ? MARKET_LABELS[bestROI.market] || bestROI.market : '—', color: 'var(--accent)', icon: '💰' },
              { label: 'Markets Tracked', value: markets.length, color: 'var(--purple)', icon: '📊' },
            ].map(s => (
              <div key={s.label} className="card" style={{ padding: '16px 18px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <div style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 5 }}>{s.label}</div>
                    <div style={{ fontFamily: 'var(--font-mono)', fontSize: 20, fontWeight: 800, color: s.color }}>
                      {loading ? '—' : s.value}
                    </div>
                  </div>
                  <span style={{ fontSize: 24 }}>{s.icon}</span>
                </div>
              </div>
            ))}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>

            {/* Market Win Rates */}
            <div className="card">
              <h3 style={{ fontSize: 15, fontWeight: 700, marginBottom: 16 }}>Market Win Rates</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {loading
                  ? [...Array(7)].map((_, i) => <div key={i} className="skeleton" style={{ height: 48 }} />)
                  : markets.sort((a, b) => b.win_rate - a.win_rate).map(m => (
                    <MarketStatRow key={m.market} stat={m} />
                  ))
                }
              </div>
            </div>

            {/* Calibration Chart */}
            <div className="card">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
                <h3 style={{ fontSize: 15, fontWeight: 700 }}>Confidence Calibration</h3>
                <select value={activeCalMkt} onChange={e => setActiveCalMkt(e.target.value)}
                  className="input" style={{ width: 'auto', fontSize: 12 }}>
                  {Object.keys(calibration).map(k => (
                    <option key={k} value={k}>{MARKET_LABELS[k] || k}</option>
                  ))}
                </select>
              </div>

              <p style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 16 }}>
                Blue = predicted confidence. Green = actual win rate. When green &lt; blue, system was overconfident.
              </p>

              {calData.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)', fontSize: 13 }}>
                  No calibration data yet — resolves automatically after 30+ predictions.
                </div>
              ) : (
                <CalibrationChart data={calData} />
              )}
            </div>
          </div>

          {/* Pattern insights */}
          <div className="card" style={{ marginTop: 20 }}>
            <h3 style={{ fontSize: 15, fontWeight: 700, marginBottom: 16 }}>📌 System Insights</h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }}>
              {generateInsights(markets).map((insight, i) => (
                <div key={i} style={{
                  background: 'var(--bg-elevated)', border: '1px solid var(--border)',
                  borderRadius: 'var(--radius)', padding: '12px 14px',
                }}>
                  <div style={{ fontSize: 18, marginBottom: 6 }}>{insight.icon}</div>
                  <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>{insight.title}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.5 }}>{insight.text}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

function MarketStatRow({ stat }: { stat: MarketStat }) {
  const color = stat.win_rate >= 70 ? 'var(--green)' : stat.win_rate >= 55 ? 'var(--accent)' : stat.win_rate >= 45 ? 'var(--amber)' : 'var(--red)';
  const roiColor = stat.roi >= 0 ? 'var(--green)' : 'var(--red)';

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <span style={{ fontSize: 12, fontWeight: 600 }}>{MARKET_LABELS[stat.market] || stat.market}</span>
          <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>{stat.won}/{stat.total}</span>
        </div>
        <div style={{ display: 'flex', gap: 12 }}>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, fontWeight: 700, color }}>
            {stat.win_rate.toFixed(1)}%
          </span>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: roiColor }}>
            ROI {stat.roi >= 0 ? '+' : ''}{stat.roi.toFixed(1)}%
          </span>
        </div>
      </div>
      <div className="stat-bar">
        <div className="stat-bar-fill" style={{ width: `${stat.win_rate}%`, background: color }} />
      </div>
    </div>
  );
}

function CalibrationChart({ data }: { data: CalibrationBucket[] }) {
  const sorted = [...data].sort((a, b) => a.bucket - b.bucket);
  return (
    <div style={{ display: 'flex', gap: 6, alignItems: 'flex-end', height: 180, padding: '0 4px' }}>
      {sorted.map(d => {
        const predicted = d.bucket;
        const actual = d.actual_win_rate;
        const error = Math.abs(d.calibration_error);
        const overconfident = d.calibration_error > 3;
        const errorColor = error <= 3 ? 'var(--green)' : error <= 10 ? 'var(--amber)' : 'var(--red)';

        return (
          <div key={d.bucket} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3 }}>
            <div style={{ fontSize: 9, color: errorColor, fontWeight: 700 }}>
              {overconfident ? '▼' : '▲'}{error.toFixed(0)}
            </div>
            <div style={{ width: '100%', position: 'relative', height: 140, display: 'flex', alignItems: 'flex-end', gap: 2 }}>
              {/* Predicted bar */}
              <div style={{
                flex: 1, height: `${predicted}%`, minHeight: 4,
                background: 'rgba(79,127,255,0.5)',
                borderRadius: '3px 3px 0 0',
              }} />
              {/* Actual bar */}
              <div style={{
                flex: 1, height: `${actual}%`, minHeight: 4,
                background: 'var(--green)',
                borderRadius: '3px 3px 0 0',
                opacity: d.total < 10 ? 0.4 : 1,
              }} />
            </div>
            <div style={{ fontSize: 9, color: 'var(--text-muted)' }}>{d.bucket}%</div>
            <div style={{ fontSize: 8, color: 'var(--text-dim)' }}>{d.total}</div>
          </div>
        );
      })}
    </div>
  );
}

function generateInsights(markets: MarketStat[]) {
  const insights = [];
  const topMarket = [...markets].sort((a, b) => b.win_rate - a.win_rate)[0];
  const worstMarket = [...markets].sort((a, b) => a.win_rate - b.win_rate)[0];
  const bestRoi = [...markets].sort((a, b) => b.roi - a.roi)[0];

  if (topMarket) insights.push({
    icon: '🏆',
    title: `Best Performing: ${MARKET_LABELS[topMarket.market] || topMarket.market}`,
    text: `${topMarket.win_rate.toFixed(1)}% win rate across ${topMarket.total} predictions. Prioritized in SAFE engine.`,
  });

  if (worstMarket) insights.push({
    icon: '⚠️',
    title: `Avoid: ${MARKET_LABELS[worstMarket.market] || worstMarket.market}`,
    text: `Only ${worstMarket.win_rate.toFixed(1)}% win rate. System reduces weight on this market automatically.`,
  });

  if (bestRoi) insights.push({
    icon: '💰',
    title: `Best ROI: ${MARKET_LABELS[bestRoi.market] || bestRoi.market}`,
    text: `+${bestRoi.roi.toFixed(1)}% ROI at avg odds of ${bestRoi.avg_odds.toFixed(2)}x. Good value market.`,
  });

  // Fill with generic insights if not enough data
  while (insights.length < 3) {
    insights.push({
      icon: '📈',
      title: 'System Learning',
      text: 'As more predictions resolve, the calibration system will auto-adjust confidence weights for better accuracy.',
    });
  }

  return insights.slice(0, 3);
}
