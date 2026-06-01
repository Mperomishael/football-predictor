'use client';

import type { FixtureFilters, PredictionMarket } from '@/types';

const MARKETS: { key: PredictionMarket | ''; label: string }[] = [
  { key: '', label: 'All Markets' },
  { key: 'over15', label: 'Over 1.5' },
  { key: 'over25', label: 'Over 2.5' },
  { key: 'btts', label: 'BTTS' },
  { key: 'homeWin', label: 'Home Win' },
  { key: 'awayWin', label: 'Away Win' },
  { key: 'draw', label: 'Draw' },
  { key: 'doubleChanceHD', label: 'Double Chance' },
  { key: 'dnbHome', label: 'DNB' },
];

const CONFIDENCE_OPTIONS = [
  { value: 0, label: 'Any' },
  { value: 50, label: '50%+' },
  { value: 60, label: '60%+' },
  { value: 70, label: '70%+' },
  { value: 75, label: '75%+' },
  { value: 80, label: '80%+' },
];

interface Props {
  filters: FixtureFilters;
  onChange: (f: FixtureFilters) => void;
}

export function FilterBar({ filters, onChange }: Props) {
  function setDate(delta: number) {
    const d = new Date(filters.date || new Date());
    d.setDate(d.getDate() + delta);
    onChange({ ...filters, date: d.toISOString().split('T')[0] });
  }

  const displayDate = filters.date
    ? new Date(filters.date + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
    : 'Today';

  const isToday = filters.date === new Date().toISOString().split('T')[0];

  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      gap: 12,
      marginBottom: 20,
      flexWrap: 'wrap',
    }}>
      {/* Date nav */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: 2,
        background: 'var(--bg-surface)',
        border: '1px solid var(--border)',
        borderRadius: 'var(--radius)',
        padding: '2px',
      }}>
        <button
          onClick={() => setDate(-1)}
          style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', padding: '6px 10px', borderRadius: 7 }}
        >‹</button>
        <button
          onClick={() => onChange({ ...filters, date: new Date().toISOString().split('T')[0] })}
          style={{
            background: isToday ? 'rgba(79,127,255,0.15)' : 'none',
            border: 'none', cursor: 'pointer',
            color: isToday ? 'var(--accent-bright)' : 'var(--text-primary)',
            padding: '6px 14px', borderRadius: 7,
            fontWeight: 600, fontSize: 13,
            minWidth: 110, textAlign: 'center',
          }}
        >
          {isToday ? '📅 Today' : displayDate}
        </button>
        <button
          onClick={() => setDate(1)}
          style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', padding: '6px 10px', borderRadius: 7 }}
        >›</button>
      </div>

      {/* Confidence filter */}
      <select
        value={filters.minConfidence || 0}
        onChange={e => onChange({ ...filters, minConfidence: Number(e.target.value) })}
        className="input"
        style={{ width: 'auto', paddingRight: 32 }}
      >
        {CONFIDENCE_OPTIONS.map(o => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>

      {/* Market chips */}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {MARKETS.map(m => {
          const active = (filters.market || '') === m.key;
          return (
            <button
              key={m.key}
              onClick={() => onChange({ ...filters, market: m.key as PredictionMarket || undefined })}
              style={{
                background: active ? 'rgba(79,127,255,0.15)' : 'var(--bg-elevated)',
                border: `1px solid ${active ? 'var(--accent)' : 'var(--border)'}`,
                color: active ? 'var(--accent-bright)' : 'var(--text-muted)',
                borderRadius: 20, padding: '5px 13px',
                fontSize: 12, fontWeight: 600, cursor: 'pointer',
                transition: 'all 0.15s',
              }}
            >
              {m.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
