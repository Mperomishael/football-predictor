'use client';

import { useState, useEffect } from 'react';
import { Sidebar } from '@/components/layout/Sidebar';

interface HistoryItem {
  id: string;
  fixture: {
    homeTeam: { name: string; logo?: string };
    awayTeam: { name: string; logo?: string };
    homeScore: number | null;
    awayScore: number | null;
    kickoffAt: string;
    competition: { name: string; logo?: string };
  };
  market: string;
  selection: string;
  odds: number;
  confidence: number;
  status: 'WON' | 'LOST' | 'PENDING' | 'VOID';
  resolvedAt?: string;
}

interface HistorySummary {
  total: number;
  won: number;
  lost: number;
  pending: number;
  winRate: number;
  avgOdds: number;
  roi: number;
}

const MARKET_LABELS: Record<string, string> = {
  over15: 'Over 1.5', over25: 'Over 2.5', under45: 'Under 4.5',
  btts: 'BTTS', homeWin: 'Home Win', awayWin: 'Away Win', draw: 'Draw',
  doubleChanceHD: 'H or D', doubleChanceDA: 'D or A', doubleChanceHA: 'H or A',
  dnbHome: 'DNB Home', dnbAway: 'DNB Away',
  homeOver05: 'Home 0.5+', awayOver05: 'Away 0.5+',
};

export default function HistoryPage() {
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [summary, setSummary] = useState<HistorySummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'ALL' | 'WON' | 'LOST' | 'PENDING'>('ALL');
  const [marketFilter, setMarketFilter] = useState('');
  const [dateRange, setDateRange] = useState<'7d' | '30d' | '90d'>('30d');

  useEffect(() => { fetchHistory(); }, [filter, marketFilter, dateRange]);

  async function fetchHistory() {
    setLoading(true);
    try {
      const params = new URLSearchParams({ range: dateRange });
      if (filter !== 'ALL') params.set('status', filter);
      if (marketFilter) params.set('market', marketFilter);

      const res = await fetch(`/api/history?${params}`);
      const json = await res.json();
      setItems(json.data || []);
      setSummary(json.summary || null);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }

  const roiColor = summary && summary.roi >= 0 ? 'var(--green)' : 'var(--red)';

  return (
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden', background: 'var(--bg-base)' }}>
      <Sidebar />
      <main style={{ flex: 1, overflowY: 'auto', padding: '28px' }}>
        <div style={{ maxWidth: 1000, margin: '0 auto' }}>

          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 24 }}>
            <div>
              <h1 style={{ fontSize: 22, fontWeight: 800, marginBottom: 4 }}>📋 Prediction History</h1>
              <p style={{ color: 'var(--text-muted)', fontSize: 14 }}>
                Historical outcomes with win/loss tracking and calibration data.
              </p>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              {(['7d', '30d', '90d'] as const).map(r => (
                <button key={r} onClick={() => setDateRange(r)}
                  style={{
                    background: dateRange === r ? 'rgba(79,127,255,0.15)' : 'var(--bg-elevated)',
                    border: `1px solid ${dateRange === r ? 'var(--accent)' : 'var(--border)'}`,
                    color: dateRange === r ? 'var(--accent-bright)' : 'var(--text-muted)',
                    borderRadius: 8, padding: '7px 14px', fontSize: 13, fontWeight: 600, cursor: 'pointer',
                  }}
                >{r}</button>
              ))}
            </div>
          </div>

          {/* Summary cards */}
          {summary && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 12, marginBottom: 22 }}>
              {[
                { label: 'Total Picks', value: summary.total, color: 'var(--accent)' },
                { label: 'Won', value: summary.won, color: 'var(--green)' },
                { label: 'Lost', value: summary.lost, color: 'var(--red)' },
                { label: 'Win Rate', value: `${summary.winRate.toFixed(1)}%`, color: summary.winRate >= 55 ? 'var(--green)' : 'var(--amber)' },
                { label: 'Est. ROI', value: `${summary.roi >= 0 ? '+' : ''}${summary.roi.toFixed(1)}%`, color: roiColor },
              ].map(s => (
                <div key={s.label} className="card" style={{ padding: '14px 16px' }}>
                  <div style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 4 }}>{s.label}</div>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: 20, fontWeight: 800, color: s.color }}>{s.value}</div>
                </div>
              ))}
            </div>
          )}

          {/* ROI bar */}
          {summary && (
            <div className="card" style={{ marginBottom: 20, padding: '14px 18px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Win Rate vs Market Expectation</span>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: summary.winRate >= summary.avgOdds ? 'var(--green)' : 'var(--amber)' }}>
                  Avg odds: {summary.avgOdds.toFixed(2)}x
                </span>
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <div className="stat-bar" style={{ flex: 1 }}>
                  <div className="stat-bar-fill" style={{
                    width: `${summary.winRate}%`,
                    background: 'var(--green)',
                  }} />
                </div>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--green)', minWidth: 40 }}>
                  {summary.winRate.toFixed(0)}%
                </span>
              </div>
            </div>
          )}

          {/* Filters */}
          <div style={{ display: 'flex', gap: 10, marginBottom: 18, flexWrap: 'wrap' }}>
            {(['ALL', 'WON', 'LOST', 'PENDING'] as const).map(f => (
              <button key={f} onClick={() => setFilter(f)}
                style={{
                  background: filter === f ? 'rgba(79,127,255,0.15)' : 'var(--bg-elevated)',
                  border: `1px solid ${filter === f ? 'var(--accent)' : 'var(--border)'}`,
                  color: filter === f ? 'var(--accent-bright)' : 'var(--text-muted)',
                  borderRadius: 20, padding: '5px 14px',
                  fontSize: 12, fontWeight: 600, cursor: 'pointer',
                }}
              >
                {f === 'WON' ? '✅ Won' : f === 'LOST' ? '❌ Lost' : f === 'PENDING' ? '⏳ Pending' : '📋 All'}
              </button>
            ))}
            <select value={marketFilter} onChange={e => setMarketFilter(e.target.value)}
              className="input" style={{ width: 'auto' }}>
              <option value="">All Markets</option>
              {Object.entries(MARKET_LABELS).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
          </div>

          {/* History table */}
          <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Match</th>
                  <th>Market</th>
                  <th>Selection</th>
                  <th>Confidence</th>
                  <th>Odds</th>
                  <th>Result</th>
                  <th>Date</th>
                </tr>
              </thead>
              <tbody>
                {loading
                  ? [...Array(8)].map((_, i) => (
                      <tr key={i}>
                        {[...Array(7)].map((_, j) => (
                          <td key={j}><div className="skeleton" style={{ height: 16 }} /></td>
                        ))}
                      </tr>
                    ))
                  : items.map(item => (
                      <HistoryRow key={item.id} item={item} />
                    ))
                }
              </tbody>
            </table>
            {!loading && items.length === 0 && (
              <div style={{ textAlign: 'center', padding: '50px', color: 'var(--text-muted)' }}>
                <div style={{ fontSize: 32, marginBottom: 10 }}>📭</div>
                No history yet — results sync automatically after matches end.
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

function HistoryRow({ item }: { item: HistoryItem }) {
  const statusConfig = {
    WON:     { color: 'var(--green)',  label: '✅ Won',    bg: 'var(--green-dim)' },
    LOST:    { color: 'var(--red)',    label: '❌ Lost',   bg: 'var(--red-dim)' },
    PENDING: { color: 'var(--amber)', label: '⏳ Pending', bg: 'var(--amber-dim)' },
    VOID:    { color: 'var(--text-muted)', label: '—  Void', bg: 'var(--bg-elevated)' },
  };
  const s = statusConfig[item.status] || statusConfig.PENDING;
  const confColor = item.confidence >= 78 ? 'var(--green)' : item.confidence >= 65 ? 'var(--accent)' : 'var(--amber)';

  return (
    <tr>
      <td>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div>
            <div style={{ fontSize: 12, fontWeight: 600 }}>
              {item.fixture.homeTeam.name} vs {item.fixture.awayTeam.name}
            </div>
            {item.fixture.homeScore !== null && (
              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                {item.fixture.homeScore} – {item.fixture.awayScore}
              </div>
            )}
          </div>
        </div>
      </td>
      <td>
        <span className="badge badge-blue" style={{ fontSize: 10 }}>
          {MARKET_LABELS[item.market] || item.market}
        </span>
      </td>
      <td style={{ fontSize: 12, maxWidth: 140, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
        {item.selection}
      </td>
      <td>
        <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, fontWeight: 700, color: confColor }}>
          {item.confidence.toFixed(0)}%
        </span>
      </td>
      <td>
        <span style={{ fontFamily: 'var(--font-mono)', fontSize: 13, fontWeight: 700, color: 'var(--amber)' }}>
          {item.odds.toFixed(2)}
        </span>
      </td>
      <td>
        <span style={{
          fontSize: 11, fontWeight: 700, color: s.color,
          background: s.bg, borderRadius: 6, padding: '3px 8px',
        }}>
          {s.label}
        </span>
      </td>
      <td style={{ fontSize: 11, color: 'var(--text-muted)' }}>
        {new Date(item.fixture.kickoffAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
      </td>
    </tr>
  );
}
