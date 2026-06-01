'use client';

import { useState, useEffect } from 'react';
import { Sidebar } from '@/components/layout/Sidebar';

interface LeagueScore {
  external_id: number;
  name: string;
  reliability_score: number;
  predictability_score: number;
  tier: string;
  avg_goals: number;
  over15_rate: number;
  over25_rate: number;
  btts_rate: number;
  upset_frequency: number;
  variance_score: number;
  safe_markets: string[];
  avoid_markets: string[];
}

const TIER_CONFIG = {
  ELITE:    { color: 'var(--green)',  bg: 'var(--green-dim)',  label: '⭐ Elite' },
  RELIABLE: { color: 'var(--accent)', bg: 'rgba(79,127,255,0.12)', label: '✅ Reliable' },
  MODERATE: { color: 'var(--amber)',  bg: 'var(--amber-dim)',  label: '⚠️ Moderate' },
  VOLATILE: { color: 'var(--red)',    bg: 'var(--red-dim)',    label: '🔴 Volatile' },
};

export default function LeagueReliabilityPage() {
  const [leagues, setLeagues] = useState<LeagueScore[]>([]);
  const [loading, setLoading] = useState(true);
  const [sortBy, setSortBy] = useState<'reliability_score' | 'over15_rate' | 'upset_frequency'>('reliability_score');
  const [filterTier, setFilterTier] = useState('ALL');

  useEffect(() => { fetchLeagues(); }, []);

  async function fetchLeagues() {
    setLoading(true);
    try {
      const res = await fetch('/api/analytics/leagues');
      const json = await res.json();
      setLeagues(json.data || []);
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  }

  const filtered = leagues
    .filter(l => filterTier === 'ALL' || l.tier === filterTier)
    .sort((a, b) => {
      if (sortBy === 'upset_frequency') return a[sortBy] - b[sortBy];
      return b[sortBy] - a[sortBy];
    });

  return (
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden', background: 'var(--bg-base)' }}>
      <Sidebar />
      <main style={{ flex: 1, overflowY: 'auto', padding: '28px' }}>
        <div style={{ maxWidth: 1100, margin: '0 auto' }}>
          <div style={{ marginBottom: 24 }}>
            <h1 style={{ fontSize: 22, fontWeight: 800, marginBottom: 4 }}>🏆 League Intelligence</h1>
            <p style={{ color: 'var(--text-muted)', fontSize: 14 }}>
              Statistical reliability scores for each league. Higher = more predictable outcomes.
            </p>
          </div>

          {/* Filters */}
          <div style={{ display: 'flex', gap: 10, marginBottom: 20, flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ display: 'flex', gap: 6 }}>
              {(['ALL', 'ELITE', 'RELIABLE', 'MODERATE', 'VOLATILE'] as const).map(t => {
                const cfg = t !== 'ALL' ? TIER_CONFIG[t] : null;
                return (
                  <button key={t} onClick={() => setFilterTier(t)}
                    style={{
                      background: filterTier === t ? (cfg?.bg || 'rgba(79,127,255,0.15)') : 'var(--bg-elevated)',
                      border: `1px solid ${filterTier === t ? (cfg?.color || 'var(--accent)') : 'var(--border)'}`,
                      color: filterTier === t ? (cfg?.color || 'var(--accent-bright)') : 'var(--text-muted)',
                      borderRadius: 20, padding: '5px 14px', fontSize: 12, fontWeight: 600, cursor: 'pointer',
                    }}
                  >{t === 'ALL' ? '📋 All' : cfg?.label}</button>
                );
              })}
            </div>
            <select value={sortBy} onChange={e => setSortBy(e.target.value as typeof sortBy)}
              className="input" style={{ width: 'auto', marginLeft: 'auto' }}>
              <option value="reliability_score">Sort: Reliability</option>
              <option value="over15_rate">Sort: Over 1.5 Rate</option>
              <option value="upset_frequency">Sort: Fewest Upsets</option>
            </select>
          </div>

          {/* League cards */}
          {loading ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: 14 }}>
              {[...Array(8)].map((_, i) => (
                <div key={i} className="skeleton" style={{ height: 240, borderRadius: 'var(--radius-lg)' }} />
              ))}
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: 14 }}>
              {filtered.map(league => <LeagueCard key={league.external_id} league={league} />)}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

function LeagueCard({ league }: { league: LeagueScore }) {
  const tier = TIER_CONFIG[league.tier as keyof typeof TIER_CONFIG] || TIER_CONFIG.MODERATE;
  const relColor = league.reliability_score >= 78 ? 'var(--green)' : league.reliability_score >= 68 ? 'var(--accent)' : league.reliability_score >= 58 ? 'var(--amber)' : 'var(--red)';

  const stats = [
    { label: 'Over 1.5', value: `${league.over15_rate}%`, color: league.over15_rate >= 82 ? 'var(--green)' : 'var(--text-muted)' },
    { label: 'Over 2.5', value: `${league.over25_rate}%`, color: league.over25_rate >= 60 ? 'var(--accent)' : 'var(--text-muted)' },
    { label: 'BTTS',     value: `${league.btts_rate}%`,   color: 'var(--text-muted)' },
    { label: 'Upsets',   value: `${league.upset_frequency}%`, color: league.upset_frequency <= 28 ? 'var(--green)' : league.upset_frequency >= 35 ? 'var(--red)' : 'var(--amber)' },
  ];

  return (
    <div className="card">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
        <div>
          <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 4 }}>{league.name}</div>
          <span style={{
            fontSize: 10, fontWeight: 700, color: tier.color,
            background: tier.bg, borderRadius: 6, padding: '2px 8px',
          }}>{tier.label}</span>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontSize: 9, color: 'var(--text-muted)', marginBottom: 2 }}>RELIABILITY</div>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 24, fontWeight: 800, color: relColor }}>
            {league.reliability_score.toFixed(0)}
          </div>
        </div>
      </div>

      {/* Reliability bar */}
      <div style={{ marginBottom: 14 }}>
        <div className="stat-bar" style={{ height: 8 }}>
          <div className="stat-bar-fill" style={{
            width: `${league.reliability_score}%`,
            background: `linear-gradient(90deg, ${relColor}66, ${relColor})`,
          }} />
        </div>
      </div>

      {/* Stats grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, marginBottom: 12 }}>
        {stats.map(s => (
          <div key={s.label} style={{
            background: 'var(--bg-elevated)', borderRadius: 8, padding: '8px 6px', textAlign: 'center',
          }}>
            <div style={{ fontSize: 9, color: 'var(--text-muted)', marginBottom: 3, textTransform: 'uppercase' }}>{s.label}</div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 13, fontWeight: 700, color: s.color }}>{s.value}</div>
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {league.safe_markets.slice(0, 3).map(m => (
          <span key={m} style={{
            fontSize: 10, color: 'var(--green)', background: 'var(--green-dim)',
            border: '1px solid rgba(34,212,122,0.25)', borderRadius: 4, padding: '2px 7px',
          }}>✓ {m}</span>
        ))}
        {league.avoid_markets.slice(0, 2).map(m => (
          <span key={m} style={{
            fontSize: 10, color: 'var(--red)', background: 'var(--red-dim)',
            border: '1px solid rgba(255,77,106,0.25)', borderRadius: 4, padding: '2px 7px',
          }}>✗ {m}</span>
        ))}
      </div>
    </div>
  );
}
