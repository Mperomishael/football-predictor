'use client';

import { useState } from 'react';
import { Sidebar } from '@/components/layout/Sidebar';
import type { RiskLevel, PredictionMarket, Accumulator } from '@/types';

const MARKET_OPTIONS: { key: PredictionMarket; label: string; desc: string }[] = [
  { key: 'over15', label: 'Over 1.5 Goals', desc: 'Match has 2+ goals' },
  { key: 'over25', label: 'Over 2.5 Goals', desc: 'Match has 3+ goals' },
  { key: 'btts', label: 'BTTS Yes', desc: 'Both teams score' },
  { key: 'homeWin', label: 'Home Win', desc: 'Home team wins' },
  { key: 'awayWin', label: 'Away Win', desc: 'Away team wins' },
  { key: 'doubleChanceHD', label: 'Home or Draw', desc: 'Home win or draw' },
  { key: 'doubleChanceDA', label: 'Draw or Away', desc: 'Draw or away win' },
  { key: 'dnbHome', label: 'DNB Home', desc: 'Home win, void on draw' },
  { key: 'dnbAway', label: 'DNB Away', desc: 'Away win, void on draw' },
];

const RISK_OPTIONS: { key: RiskLevel; label: string; desc: string; color: string; minConf: number }[] = [
  { key: 'SAFE', label: 'Safe', desc: '70%+ confidence only', color: 'var(--green)', minConf: 70 },
  { key: 'MODERATE', label: 'Moderate', desc: '60%+ confidence', color: 'var(--amber)', minConf: 60 },
  { key: 'AGGRESSIVE', label: 'Aggressive', desc: '50%+ confidence', color: 'var(--red)', minConf: 50 },
];

export default function AccumulatorsPage() {
  const [targetOdds, setTargetOdds] = useState('5.00');
  const [riskLevel, setRiskLevel] = useState<RiskLevel>('MODERATE');
  const [markets, setMarkets] = useState<PredictionMarket[]>(['over25', 'btts', 'homeWin']);
  const [maxLegs, setMaxLegs] = useState(6);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<Accumulator | null>(null);
  const [error, setError] = useState('');

  function toggleMarket(key: PredictionMarket) {
    setMarkets(m => m.includes(key) ? m.filter(k => k !== key) : [...m, key]);
  }

  async function buildAccumulator() {
    if (!markets.length) { setError('Select at least one market'); return; }
    const odds = parseFloat(targetOdds);
    if (isNaN(odds) || odds < 1.5) { setError('Target odds must be ≥ 1.50'); return; }

    setLoading(true);
    setError('');
    setResult(null);

    try {
      const res = await fetch('/api/accumulators', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetOdds: odds, riskLevel, markets, maxLegs }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Build failed');
      setResult(json.data);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  const selectedRisk = RISK_OPTIONS.find(r => r.key === riskLevel)!;

  return (
    <div className="flex h-screen overflow-hidden" style={{ background: 'var(--bg-base)' }}>
      <Sidebar />

      <main style={{ flex: 1, overflowY: 'auto', padding: '28px' }}>
        <div style={{ maxWidth: 960, margin: '0 auto' }}>
          <h1 style={{ fontSize: 22, fontWeight: 800, marginBottom: 4 }}>Smart Accumulator</h1>
          <p style={{ color: 'var(--text-muted)', marginBottom: 28, fontSize: 14 }}>
            Set your target odds and risk level — the engine selects the safest combination of matches to hit your target.
          </p>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20, marginBottom: 24 }}>
            {/* Target Odds */}
            <div className="card">
              <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 8, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                Target Odds
              </label>
              <input
                type="number"
                value={targetOdds}
                onChange={e => setTargetOdds(e.target.value)}
                step="0.5"
                min="1.5"
                className="input"
                style={{ fontFamily: 'var(--font-mono)', fontSize: 22, fontWeight: 800, color: 'var(--amber)', padding: '12px 14px' }}
              />
              <div style={{ marginTop: 10, display: 'flex', gap: 8 }}>
                {[2, 3, 5, 10, 20].map(o => (
                  <button key={o} onClick={() => setTargetOdds(o.toFixed(2))}
                    style={{
                      background: parseFloat(targetOdds) === o ? 'rgba(79,127,255,0.15)' : 'var(--bg-elevated)',
                      border: `1px solid ${parseFloat(targetOdds) === o ? 'var(--accent)' : 'var(--border)'}`,
                      color: parseFloat(targetOdds) === o ? 'var(--accent-bright)' : 'var(--text-muted)',
                      borderRadius: 6, padding: '4px 10px', fontSize: 12, fontWeight: 700, cursor: 'pointer',
                    }}
                  >{o}.00</button>
                ))}
              </div>
            </div>

            {/* Max Legs */}
            <div className="card">
              <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 8, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                Max Legs
              </label>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <input
                  type="range" min={2} max={12} value={maxLegs}
                  onChange={e => setMaxLegs(Number(e.target.value))}
                  style={{ flex: 1 }}
                />
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 28, fontWeight: 800, color: 'var(--purple)', minWidth: 40 }}>
                  {maxLegs}
                </span>
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 8 }}>
                Maximum number of matches in the accumulator
              </div>
            </div>
          </div>

          {/* Risk Level */}
          <div className="card" style={{ marginBottom: 20 }}>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 12, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              Risk Level
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
              {RISK_OPTIONS.map(r => (
                <button
                  key={r.key}
                  onClick={() => setRiskLevel(r.key)}
                  style={{
                    background: riskLevel === r.key ? `${r.color}18` : 'var(--bg-elevated)',
                    border: `2px solid ${riskLevel === r.key ? r.color : 'var(--border)'}`,
                    borderRadius: 'var(--radius)',
                    padding: '14px',
                    cursor: 'pointer',
                    textAlign: 'left',
                    transition: 'all 0.15s',
                  }}
                >
                  <div style={{ fontSize: 15, fontWeight: 700, color: riskLevel === r.key ? r.color : 'var(--text-primary)', marginBottom: 4 }}>
                    {r.label}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{r.desc}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Allowed Markets */}
          <div className="card" style={{ marginBottom: 24 }}>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 12, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              Allowed Markets ({markets.length} selected)
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
              {MARKET_OPTIONS.map(m => {
                const selected = markets.includes(m.key);
                return (
                  <button
                    key={m.key}
                    onClick={() => toggleMarket(m.key)}
                    className={`market-card ${selected ? 'selected' : ''}`}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 3 }}>
                      <span style={{ fontSize: 13, fontWeight: 600, color: selected ? 'var(--accent-bright)' : 'var(--text-primary)' }}>
                        {m.label}
                      </span>
                      {selected && <span style={{ color: 'var(--accent)', fontSize: 14 }}>✓</span>}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{m.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {error && (
            <div style={{
              background: 'var(--red-dim)', border: '1px solid rgba(255,77,106,0.3)',
              borderRadius: 'var(--radius)', padding: '12px 16px',
              color: 'var(--red)', fontSize: 13, marginBottom: 16,
            }}>
              {error}
            </div>
          )}

          <button
            onClick={buildAccumulator}
            disabled={loading}
            className="btn btn-primary"
            style={{ width: '100%', justifyContent: 'center', padding: '14px', fontSize: 15 }}
          >
            {loading ? <SpinIcon /> : '🎯'}
            {loading ? 'Building Accumulator...' : `Build Accumulator (Target: ${parseFloat(targetOdds).toFixed(2)}x)`}
          </button>

          {/* Result */}
          {result && <AccumulatorResult accumulator={result} />}
        </div>
      </main>
    </div>
  );
}

function AccumulatorResult({ accumulator }: { accumulator: Accumulator }) {
  const targetReached = accumulator.actualOdds >= accumulator.targetOdds;

  return (
    <div className="card" style={{ marginTop: 24 }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
        <div>
          <h3 style={{ fontSize: 18, fontWeight: 800 }}>
            {targetReached ? '✅' : '⚠️'} Your Accumulator
          </h3>
          <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 3 }}>
            {accumulator.legs.length} legs · {targetReached ? 'Target reached' : 'Below target'}
          </div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 3 }}>Combined Odds</div>
          <div style={{
            fontFamily: 'var(--font-mono)', fontSize: 28, fontWeight: 800,
            color: targetReached ? 'var(--green)' : 'var(--amber)',
          }}>
            {accumulator.actualOdds.toFixed(3)}
          </div>
          {accumulator.targetOdds && (
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              Target: {accumulator.targetOdds.toFixed(2)}
            </div>
          )}
        </div>
      </div>

      {/* Legs */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {accumulator.legs.map((leg, i) => (
          <div key={i} style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            background: 'var(--bg-elevated)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius)',
            padding: '12px 16px',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <div style={{
                width: 28, height: 28, borderRadius: '50%',
                background: 'rgba(79,127,255,0.15)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontFamily: 'var(--font-mono)', fontSize: 12, fontWeight: 700, color: 'var(--accent-bright)',
              }}>
                {i + 1}
              </div>
              <div>
                <div style={{ fontSize: 13, fontWeight: 600 }}>
                  {leg.fixture?.homeTeam?.name} vs {leg.fixture?.awayTeam?.name}
                </div>
                <div style={{ fontSize: 12, color: 'var(--accent-bright)', marginTop: 2 }}>
                  {leg.selection}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
              <ConfidencePill value={leg.confidence} />
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>Odds</div>
                <div style={{ fontFamily: 'var(--font-mono)', fontWeight: 800, fontSize: 16, color: 'var(--amber)' }}>
                  {leg.odds.toFixed(2)}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ConfidencePill({ value }: { value: number }) {
  const color = value >= 75 ? 'var(--green)' : value >= 60 ? 'var(--accent)' : 'var(--amber)';
  return (
    <div style={{
      background: `${color}18`, border: `1px solid ${color}44`,
      borderRadius: 20, padding: '3px 10px',
      fontFamily: 'var(--font-mono)', fontSize: 12, fontWeight: 700, color,
    }}>
      {value.toFixed(0)}%
    </div>
  );
}

function SpinIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"
      style={{ animation: 'spin 1s linear infinite' }}>
      <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" />
    </svg>
  );
}
