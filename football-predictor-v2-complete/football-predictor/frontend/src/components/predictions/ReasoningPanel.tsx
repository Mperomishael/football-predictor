'use client';

import { useState, useEffect } from 'react';

interface ReasoningData {
  over15_reasons: string[];
  over25_reasons: string[];
  btts_reasons: string[];
  home_win_reasons: string[];
  away_win_reasons: string[];
  draw_reasons: string[];
  double_chance_reasons: string[];
  under45_reasons: string[];
  top_insights: string[];
}

interface Props {
  fixtureId: string;
  homeTeam: string;
  awayTeam: string;
  predictionReasoning?: unknown; // stored JSON from DB
}

const MARKET_TABS = [
  { key: 'top_insights',        label: 'Top Insights', icon: '⭐', color: 'var(--amber)' },
  { key: 'over15_reasons',      label: 'Over 1.5',     icon: '⚽', color: 'var(--green)' },
  { key: 'over25_reasons',      label: 'Over 2.5',     icon: '📈', color: 'var(--accent)' },
  { key: 'btts_reasons',        label: 'BTTS',         icon: '💥', color: 'var(--purple)' },
  { key: 'home_win_reasons',    label: 'Home Win',     icon: '🏠', color: 'var(--amber)' },
  { key: 'away_win_reasons',    label: 'Away Win',     icon: '✈️', color: 'var(--cyan)' },
  { key: 'under45_reasons',     label: 'Under 4.5',   icon: '🔒', color: 'var(--green)' },
  { key: 'double_chance_reasons', label: 'Dbl Chance', icon: '🛡️', color: 'var(--accent)' },
] as const;

type TabKey = typeof MARKET_TABS[number]['key'];

export function ReasoningPanel({ fixtureId, homeTeam, awayTeam, predictionReasoning }: Props) {
  const [data, setData] = useState<ReasoningData | null>(null);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<TabKey>('top_insights');
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (open && !data) {
      loadReasoning();
    }
  }, [open]);

  async function loadReasoning() {
    // Use stored reasoning from DB if available
    if (predictionReasoning && typeof predictionReasoning === 'object') {
      const stored = predictionReasoning as ReasoningData;
      if (stored.top_insights?.length) {
        setData(stored);
        return;
      }
    }

    // Otherwise fetch from API
    setLoading(true);
    try {
      const res = await fetch(`/api/predictions/${fixtureId}/reasoning`);
      const json = await res.json();
      if (json.data) setData(json.data);
    } catch (e) {
      console.error('Failed to load reasoning:', e);
    } finally {
      setLoading(false);
    }
  }

  const activeReasons: string[] = data ? (data[activeTab] || []) : [];
  const activeTab_ = MARKET_TABS.find(t => t.key === activeTab)!;

  return (
    <div>
      {/* Toggle button */}
      <button
        onClick={() => setOpen(o => !o)}
        style={{
          display: 'flex', alignItems: 'center', gap: 6,
          background: open ? 'rgba(79,127,255,0.12)' : 'var(--bg-elevated)',
          border: `1px solid ${open ? 'rgba(79,127,255,0.25)' : 'var(--border)'}`,
          borderRadius: 8, padding: '6px 12px',
          fontSize: 11, fontWeight: 600,
          color: open ? 'var(--accent-bright)' : 'var(--text-muted)',
          cursor: 'pointer', transition: 'all 0.15s',
          width: '100%',
        }}
      >
        <span>💡</span>
        <span>{open ? 'Hide' : 'Show'} Reasoning</span>
        <span style={{ marginLeft: 'auto' }}>{open ? '▲' : '▼'}</span>
      </button>

      {/* Panel */}
      {open && (
        <div style={{
          marginTop: 8,
          background: 'var(--bg-elevated)',
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius)',
          overflow: 'hidden',
        }}>
          {/* Market tabs */}
          <div style={{
            display: 'flex', overflowX: 'auto', gap: 2,
            padding: '8px 8px 0',
            borderBottom: '1px solid var(--border)',
          }}>
            {MARKET_TABS.map(tab => (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                style={{
                  display: 'flex', alignItems: 'center', gap: 4,
                  padding: '6px 10px',
                  borderRadius: '6px 6px 0 0',
                  border: 'none',
                  background: activeTab === tab.key ? 'var(--bg-card)' : 'transparent',
                  borderBottom: activeTab === tab.key ? `2px solid ${tab.color}` : '2px solid transparent',
                  color: activeTab === tab.key ? 'var(--text-primary)' : 'var(--text-muted)',
                  fontSize: 11, fontWeight: activeTab === tab.key ? 700 : 500,
                  cursor: 'pointer', whiteSpace: 'nowrap',
                  transition: 'all 0.15s',
                }}
              >
                <span>{tab.icon}</span>
                <span>{tab.label}</span>
              </button>
            ))}
          </div>

          {/* Reasons */}
          <div style={{ padding: '12px 14px', minHeight: 80 }}>
            {loading ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {[1, 2, 3].map(i => (
                  <div key={i} className="skeleton" style={{ height: 20, borderRadius: 6 }} />
                ))}
              </div>
            ) : activeReasons.length === 0 ? (
              <div style={{ color: 'var(--text-muted)', fontSize: 12, textAlign: 'center', padding: '16px 0' }}>
                No reasoning data for this market.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {activeReasons.map((reason, i) => (
                  <div key={i} style={{
                    display: 'flex', alignItems: 'flex-start', gap: 8,
                    padding: '7px 10px',
                    background: 'var(--bg-card)',
                    border: `1px solid ${activeTab_?.color}22`,
                    borderLeft: `3px solid ${activeTab_?.color}`,
                    borderRadius: '0 6px 6px 0',
                    fontSize: 12, lineHeight: 1.5, color: 'var(--text-primary)',
                  }}>
                    <span style={{ fontSize: 14, flexShrink: 0, marginTop: 1 }}>{activeTab_?.icon}</span>
                    <span>{reason}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Footer note */}
          <div style={{
            padding: '8px 14px',
            borderTop: '1px solid var(--border)',
            fontSize: 10, color: 'var(--text-dim)',
            background: 'var(--bg-card)',
          }}>
            Statistical analysis based on form, H2H, season stats, and league patterns.
            Not a guarantee of outcome.
          </div>
        </div>
      )}
    </div>
  );
}
