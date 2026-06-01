'use client';

import { useState, useEffect } from 'react';
import { Sidebar } from '@/components/layout/Sidebar';
import type { PredictionWeights } from '@/types';

interface WeightSlider {
  key: keyof PredictionWeights;
  label: string;
  description: string;
  color: string;
  icon: string;
}

const WEIGHT_CONFIG: WeightSlider[] = [
  { key: 'recentFormWeight', label: 'Recent Form', description: 'Last 5–10 match results (W/D/L)', color: 'var(--accent)', icon: '📈' },
  { key: 'h2hWeight', label: 'Head to Head', description: 'Historical H2H record between teams', color: 'var(--purple)', icon: '⚔️' },
  { key: 'homeAwayWeight', label: 'Home/Away Performance', description: 'Team stats split by venue', color: 'var(--green)', icon: '🏠' },
  { key: 'goalsTrendWeight', label: 'Goals Trend', description: 'Average goals scored/conceded trends', color: 'var(--amber)', icon: '⚽' },
  { key: 'oddsWeight', label: 'Bookmaker Odds', description: 'Market implied probability from odds', color: 'var(--cyan)', icon: '📊' },
  { key: 'injuryWeight', label: 'Injury Impact', description: 'Key player absences and squad depth', color: 'var(--red)', icon: '🏥' },
  { key: 'streakWeight', label: 'Win/Loss Streaks', description: 'Momentum from consecutive results', color: '#f59e0b', icon: '🔥' },
];

export default function AdminWeightsPage() {
  const [weights, setWeights] = useState<Partial<PredictionWeights>>({
    recentFormWeight: 0.25,
    h2hWeight: 0.15,
    homeAwayWeight: 0.20,
    goalsTrendWeight: 0.15,
    oddsWeight: 0.15,
    injuryWeight: 0.05,
    streakWeight: 0.05,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [history, setHistory] = useState<PredictionWeights[]>([]);

  useEffect(() => { fetchWeights(); }, []);

  async function fetchWeights() {
    try {
      const res = await fetch('/api/admin/weights');
      const json = await res.json();
      if (json.data) setWeights(json.data);
      if (json.history) setHistory(json.history);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }

  function handleSlide(key: keyof PredictionWeights, value: number) {
    setWeights(w => ({ ...w, [key]: value / 100 }));
    setSaved(false);
  }

  const total = WEIGHT_CONFIG.reduce((sum, w) => sum + ((weights[w.key] as number) || 0), 0);
  const totalPct = Math.round(total * 100);
  const isValid = Math.abs(total - 1.0) < 0.005;

  function normalize() {
    if (total === 0) return;
    const factor = 1 / total;
    const normalized = {} as typeof weights;
    WEIGHT_CONFIG.forEach(w => {
      normalized[w.key] = parseFloat((((weights[w.key] as number) || 0) * factor).toFixed(4)) as never;
    });
    setWeights(normalized);
  }

  async function save() {
    if (!isValid) { normalize(); return; }
    setSaving(true);
    try {
      await fetch('/api/admin/weights', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(weights),
      });
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
      fetchWeights();
    } catch (e) {
      console.error(e);
    } finally {
      setSaving(false);
    }
  }

  function resetDefaults() {
    setWeights({
      recentFormWeight: 0.25,
      h2hWeight: 0.15,
      homeAwayWeight: 0.20,
      goalsTrendWeight: 0.15,
      oddsWeight: 0.15,
      injuryWeight: 0.05,
      streakWeight: 0.05,
    });
    setSaved(false);
  }

  return (
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden', background: 'var(--bg-base)' }}>
      <Sidebar />
      <main style={{ flex: 1, overflowY: 'auto', padding: '28px' }}>
        <div style={{ maxWidth: 900, margin: '0 auto' }}>

          {/* Header */}
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 28 }}>
            <div>
              <h1 style={{ fontSize: 22, fontWeight: 800, marginBottom: 4 }}>⚖️ Prediction Weights</h1>
              <p style={{ color: 'var(--text-muted)', fontSize: 14 }}>
                Adjust how much each factor influences the final prediction score. Weights must sum to 100%.
              </p>
            </div>
            <div style={{ display: 'flex', gap: 10 }}>
              <button onClick={resetDefaults} className="btn btn-ghost">Reset Defaults</button>
              <button onClick={save} disabled={saving} className="btn btn-primary">
                {saving ? '⏳ Saving...' : saved ? '✅ Saved!' : '💾 Save Weights'}
              </button>
            </div>
          </div>

          {/* Total indicator */}
          <div className="card" style={{ marginBottom: 24, padding: '16px 20px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
              <div>
                <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>Total Weight</span>
                <span style={{
                  fontFamily: 'var(--font-mono)', fontSize: 24, fontWeight: 800,
                  color: isValid ? 'var(--green)' : 'var(--red)', marginLeft: 12,
                }}>
                  {totalPct}%
                </span>
              </div>
              {!isValid && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span style={{ fontSize: 12, color: 'var(--amber)' }}>
                    {totalPct > 100 ? `${totalPct - 100}% over` : `${100 - totalPct}% under`} — click Normalize
                  </span>
                  <button onClick={normalize} className="btn btn-ghost" style={{ padding: '6px 14px', fontSize: 12 }}>
                    Auto-Normalize
                  </button>
                </div>
              )}
              {isValid && <span style={{ fontSize: 12, color: 'var(--green)' }}>✅ Weights balanced</span>}
            </div>
            {/* Weight distribution bar */}
            <div style={{ height: 12, borderRadius: 6, overflow: 'hidden', display: 'flex', gap: 1 }}>
              {WEIGHT_CONFIG.map(w => (
                <div
                  key={w.key}
                  style={{
                    height: '100%',
                    width: `${((weights[w.key] as number) || 0) * 100}%`,
                    background: w.color,
                    transition: 'width 0.3s ease',
                    minWidth: 2,
                  }}
                  title={`${w.label}: ${(((weights[w.key] as number) || 0) * 100).toFixed(1)}%`}
                />
              ))}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 14px', marginTop: 8 }}>
              {WEIGHT_CONFIG.map(w => (
                <div key={w.key} style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                  <div style={{ width: 8, height: 8, borderRadius: '50%', background: w.color, flexShrink: 0 }} />
                  <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{w.label}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Weight sliders */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {loading
              ? WEIGHT_CONFIG.map((_, i) => (
                  <div key={i} className="skeleton" style={{ height: 100, borderRadius: 'var(--radius-lg)' }} />
                ))
              : WEIGHT_CONFIG.map(w => (
                  <WeightSliderCard
                    key={w.key}
                    config={w}
                    value={(weights[w.key] as number) || 0}
                    onChange={(v) => handleSlide(w.key, v)}
                  />
                ))}
          </div>

          {/* History */}
          {history.length > 0 && (
            <div className="card" style={{ marginTop: 28 }}>
              <h3 style={{ fontSize: 15, fontWeight: 700, marginBottom: 16 }}>Recent Changes</h3>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Form</th>
                    <th>H2H</th>
                    <th>Home/Away</th>
                    <th>Goals</th>
                    <th>Odds</th>
                    <th>Injury</th>
                    <th>Streak</th>
                  </tr>
                </thead>
                <tbody>
                  {history.slice(0, 5).map((h) => (
                    <tr key={h.id}>
                      <td style={{ color: 'var(--text-muted)', fontSize: 12 }}>
                        {new Date(h.updatedAt).toLocaleDateString()}
                      </td>
                      {(['recentFormWeight','h2hWeight','homeAwayWeight','goalsTrendWeight','oddsWeight','injuryWeight','streakWeight'] as (keyof PredictionWeights)[]).map(k => (
                        <td key={k} style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}>
                          {((h[k] as number) * 100).toFixed(0)}%
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

function WeightSliderCard({
  config, value, onChange
}: {
  config: WeightSlider;
  value: number;
  onChange: (v: number) => void;
}) {
  const pct = Math.round(value * 100);

  return (
    <div className="card" style={{ padding: '18px 22px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{
            width: 40, height: 40, borderRadius: 10,
            background: `${config.color}18`,
            border: `1px solid ${config.color}33`,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 18,
          }}>
            {config.icon}
          </div>
          <div>
            <div style={{ fontSize: 14, fontWeight: 700 }}>{config.label}</div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{config.description}</div>
          </div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div style={{
            fontFamily: 'var(--font-mono)', fontSize: 24, fontWeight: 800,
            color: config.color, lineHeight: 1,
          }}>
            {pct}%
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <button
          onClick={() => onChange(Math.max(0, pct - 1))}
          style={{
            width: 28, height: 28, borderRadius: 6,
            background: 'var(--bg-elevated)', border: '1px solid var(--border)',
            color: 'var(--text-muted)', cursor: 'pointer', fontSize: 16, lineHeight: 1,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}
        >−</button>

        <div style={{ flex: 1, position: 'relative' }}>
          <input
            type="range"
            min={0} max={60} value={pct}
            onChange={e => onChange(Number(e.target.value))}
            style={{
              width: '100%', height: 6, borderRadius: 3,
              appearance: 'none', outline: 'none',
              background: `linear-gradient(to right, ${config.color} 0%, ${config.color} ${(pct / 60) * 100}%, var(--bg-elevated) ${(pct / 60) * 100}%, var(--bg-elevated) 100%)`,
              cursor: 'pointer',
            }}
          />
        </div>

        <button
          onClick={() => onChange(Math.min(60, pct + 1))}
          style={{
            width: 28, height: 28, borderRadius: 6,
            background: 'var(--bg-elevated)', border: '1px solid var(--border)',
            color: 'var(--text-muted)', cursor: 'pointer', fontSize: 16, lineHeight: 1,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}
        >+</button>
      </div>

      {/* Mini preview bar */}
      <div className="stat-bar" style={{ marginTop: 10, height: 4 }}>
        <div
          className="stat-bar-fill"
          style={{ width: `${(pct / 60) * 100}%`, background: config.color }}
        />
      </div>
    </div>
  );
}
