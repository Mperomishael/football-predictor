'use client';

import { useState } from 'react';
import { Sidebar } from '@/components/layout/Sidebar';

type EngineMode = 'SAFE' | 'BALANCED' | 'AGGRESSIVE';

const ENGINE_CONFIG = {
  SAFE: {
    label: 'Safe Mode',
    icon: '🛡️',
    color: 'var(--green)',
    bg: 'var(--green-dim)',
    border: 'rgba(34,212,122,0.3)',
    markets: ['over15', 'under45', 'doubleChanceHD', 'doubleChanceDA', 'homeOver05', 'awayOver05'],
    minConf: 78,
    maxOdds: 15,
    desc: 'Low-volatility markets only. Min 78% confidence. Stable leagues.',
  },
  BALANCED: {
    label: 'Balanced Mode',
    icon: '⚖️',
    color: 'var(--amber)',
    bg: 'var(--amber-dim)',
    border: 'rgba(245,166,35,0.3)',
    markets: ['over15', 'over25', 'under45', 'doubleChanceHD', 'doubleChanceDA', 'dnbHome', 'dnbAway'],
    minConf: 65,
    maxOdds: 50,
    desc: 'Includes DNB and Over 2.5. Min 65% confidence.',
  },
  AGGRESSIVE: {
    label: 'Aggressive Mode',
    icon: '🔥',
    color: 'var(--red)',
    bg: 'var(--red-dim)',
    border: 'rgba(255,77,106,0.3)',
    markets: ['over15', 'over25', 'btts', 'homeWin', 'awayWin', 'doubleChanceHD', 'dnbHome', 'under45'],
    minConf: 55,
    maxOdds: 200,
    desc: 'All markets. Includes BTTS, Win markets. Min 55% confidence.',
  },
};

const ALL_MARKETS = [
  { key: 'over15', label: 'Over 1.5 Goals', safety: 'SAFE', icon: '⚽' },
  { key: 'under45', label: 'Under 4.5 Goals', safety: 'SAFE', icon: '🔒' },
  { key: 'doubleChanceHD', label: 'Home or Draw', safety: 'SAFE', icon: '🏠' },
  { key: 'doubleChanceDA', label: 'Draw or Away', safety: 'SAFE', icon: '✈️' },
  { key: 'homeOver05', label: 'Home Over 0.5', safety: 'SAFE', icon: '🎯' },
  { key: 'awayOver05', label: 'Away Over 0.5', safety: 'SAFE', icon: '🎯' },
  { key: 'over25', label: 'Over 2.5 Goals', safety: 'BALANCED', icon: '📈' },
  { key: 'dnbHome', label: 'Draw No Bet Home', safety: 'BALANCED', icon: '🛡' },
  { key: 'dnbAway', label: 'Draw No Bet Away', safety: 'BALANCED', icon: '🛡' },
  { key: 'doubleChanceHA', label: 'Home or Away', safety: 'BALANCED', icon: '⚡' },
  { key: 'btts', label: 'Both Teams Score', safety: 'AGGRESSIVE', icon: '💥' },
  { key: 'homeWin', label: 'Home Win', safety: 'AGGRESSIVE', icon: '🏆' },
  { key: 'awayWin', label: 'Away Win', safety: 'AGGRESSIVE', icon: '🏆' },
  { key: 'over35', label: 'Over 3.5 Goals', safety: 'AGGRESSIVE', icon: '📊' },
];

interface GeneratedSlip {
  slip_index: number;
  combined_odds: number;
  target_reached: boolean;
  safety_score: number;
  diversity_score: number;
  correlation_risk: number;
  engine_mode: string;
  warnings: string[];
  legs: Array<{
    fixture_id: string;
    home_team: string;
    away_team: string;
    competition_id: string;
    market: string;
    selection: string;
    odds: number;
    confidence: number;
  }>;
}

export default function SlipsPage() {
  const [engineMode, setEngineMode] = useState<EngineMode>('SAFE');
  const [targetOdds, setTargetOdds] = useState('3.00');
  const [numSlips, setNumSlips] = useState(5);
  const [markets, setMarkets] = useState<string[]>(ENGINE_CONFIG.SAFE.markets);
  const [excludedLeagues, setExcludedLeagues] = useState<string[]>([]);
  const [minConf, setMinConf] = useState<number | ''>('');
  const [maxLegs, setMaxLegs] = useState(5);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{
    slips: GeneratedSlip[];
    session_diversity_score: number;
    validation: { warnings: string[] };
    total_generated: number;
  } | null>(null);
  const [error, setError] = useState('');

  function selectEngine(mode: EngineMode) {
    setEngineMode(mode);
    setMarkets(ENGINE_CONFIG[mode].markets);
    setMinConf('');
    setMaxLegs(mode === 'SAFE' ? 5 : mode === 'BALANCED' ? 6 : 8);
  }

  function toggleMarket(key: string) {
    setMarkets(m => m.includes(key) ? m.filter(k => k !== key) : [...m, key]);
  }

  async function generate() {
    const odds = parseFloat(targetOdds);
    if (isNaN(odds) || odds < 1.1) { setError('Target odds must be ≥ 1.10'); return; }
    if (!markets.length) { setError('Select at least one market'); return; }

    setLoading(true);
    setError('');
    setResult(null);

    try {
      const res = await fetch('/api/slips', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetOdds: odds,
          engineMode,
          numSlips,
          allowedMarkets: markets,
          excludedLeagues,
          minConfidence: minConf || undefined,
          maxLegs,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Generation failed');
      setResult(json);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  const cfg = ENGINE_CONFIG[engineMode];

  return (
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden', background: 'var(--bg-base)' }}>
      <Sidebar />
      <main style={{ flex: 1, overflowY: 'auto' }}>

        {/* Header */}
        <div style={{
          borderBottom: '1px solid var(--border)',
          background: 'var(--bg-surface)',
          padding: '18px 28px',
          position: 'sticky', top: 0, zIndex: 10,
        }}>
          <h1 style={{ fontSize: 20, fontWeight: 800, marginBottom: 2 }}>🎯 Smart Slip Generator</h1>
          <p style={{ color: 'var(--text-muted)', fontSize: 13 }}>
            Statistical decision-support engine. Diversified, correlation-filtered, safety-scored.
          </p>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '380px 1fr', height: 'calc(100vh - 65px)', overflow: 'hidden' }}>

          {/* ── LEFT PANEL: Controls ────────────────────── */}
          <div style={{
            borderRight: '1px solid var(--border)',
            background: 'var(--bg-surface)',
            overflowY: 'auto',
            padding: '20px',
          }}>

            {/* Engine Mode */}
            <SectionLabel>Engine Mode</SectionLabel>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 20 }}>
              {(Object.entries(ENGINE_CONFIG) as [EngineMode, typeof ENGINE_CONFIG.SAFE][]).map(([mode, config]) => (
                <button
                  key={mode}
                  onClick={() => selectEngine(mode)}
                  style={{
                    background: engineMode === mode ? config.bg : 'var(--bg-elevated)',
                    border: `2px solid ${engineMode === mode ? config.border : 'var(--border)'}`,
                    borderRadius: 'var(--radius)',
                    padding: '12px 14px',
                    cursor: 'pointer',
                    textAlign: 'left',
                    transition: 'all 0.15s',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                    <span style={{ fontSize: 16 }}>{config.icon}</span>
                    <span style={{ fontSize: 13, fontWeight: 700, color: engineMode === mode ? config.color : 'var(--text-primary)' }}>
                      {config.label}
                    </span>
                    <span style={{ marginLeft: 'auto', fontSize: 10, color: 'var(--text-muted)' }}>
                      {config.minConf}%+ conf
                    </span>
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', paddingLeft: 24 }}>{config.desc}</div>
                </button>
              ))}
            </div>

            {/* Target Odds */}
            <SectionLabel>Target Odds</SectionLabel>
            <div style={{ marginBottom: 16 }}>
              <input
                type="number" step="0.5" min="1.1" max={cfg.maxOdds}
                value={targetOdds}
                onChange={e => setTargetOdds(e.target.value)}
                className="input"
                style={{ fontFamily: 'var(--font-mono)', fontSize: 20, fontWeight: 800, color: 'var(--amber)', marginBottom: 8 }}
              />
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {[1.5, 2, 3, 5, 8, 10].filter(o => o <= cfg.maxOdds).map(o => (
                  <button key={o} onClick={() => setTargetOdds(o.toFixed(2))}
                    style={{
                      background: parseFloat(targetOdds) === o ? `${cfg.color}20` : 'var(--bg-elevated)',
                      border: `1px solid ${parseFloat(targetOdds) === o ? cfg.border : 'var(--border)'}`,
                      color: parseFloat(targetOdds) === o ? cfg.color : 'var(--text-muted)',
                      borderRadius: 6, padding: '4px 10px',
                      fontSize: 12, fontWeight: 700, cursor: 'pointer',
                    }}
                  >{o.toFixed(2)}x</button>
                ))}
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 6 }}>
                Max for {engineMode} mode: {cfg.maxOdds}x
              </div>
            </div>

            {/* Num Slips + Max Legs */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 16 }}>
              <div>
                <SectionLabel>Number of Slips</SectionLabel>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <button onClick={() => setNumSlips(n => Math.max(1, n - 1))} style={controlBtn}>−</button>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: 22, fontWeight: 800, color: 'var(--accent)', flex: 1, textAlign: 'center' }}>{numSlips}</span>
                  <button onClick={() => setNumSlips(n => Math.min(20, n + 1))} style={controlBtn}>+</button>
                </div>
              </div>
              <div>
                <SectionLabel>Max Legs</SectionLabel>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <button onClick={() => setMaxLegs(n => Math.max(2, n - 1))} style={controlBtn}>−</button>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: 22, fontWeight: 800, color: 'var(--purple)', flex: 1, textAlign: 'center' }}>{maxLegs}</span>
                  <button onClick={() => setMaxLegs(n => Math.min(12, n + 1))} style={controlBtn}>+</button>
                </div>
              </div>
            </div>

            {/* Min Confidence override */}
            <SectionLabel>Min Confidence Override</SectionLabel>
            <div style={{ marginBottom: 16 }}>
              <input
                type="number" min={40} max={95} step={1}
                value={minConf}
                onChange={e => setMinConf(e.target.value ? Number(e.target.value) : '')}
                placeholder={`Default: ${cfg.minConf}%`}
                className="input"
                style={{ marginBottom: 4 }}
              />
              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Leave blank to use engine default</div>
            </div>

            {/* Allowed Markets */}
            <SectionLabel>Allowed Markets ({markets.length} selected)</SectionLabel>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5, marginBottom: 20 }}>
              {ALL_MARKETS.map(m => {
                const selected = markets.includes(m.key);
                const isEngineMarket = cfg.markets.includes(m.key);
                const safetyColor = m.safety === 'SAFE' ? 'var(--green)' : m.safety === 'BALANCED' ? 'var(--amber)' : 'var(--red)';
                return (
                  <button key={m.key} onClick={() => toggleMarket(m.key)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 8,
                      background: selected ? `${safetyColor}12` : 'var(--bg-elevated)',
                      border: `1px solid ${selected ? `${safetyColor}44` : 'var(--border)'}`,
                      borderRadius: 8, padding: '8px 12px',
                      cursor: 'pointer', textAlign: 'left', transition: 'all 0.15s',
                    }}
                  >
                    <span style={{ fontSize: 14 }}>{m.icon}</span>
                    <span style={{ fontSize: 12, fontWeight: 600, color: selected ? 'var(--text-primary)' : 'var(--text-muted)', flex: 1 }}>
                      {m.label}
                    </span>
                    <span style={{
                      fontSize: 10, fontWeight: 700, color: safetyColor,
                      background: `${safetyColor}18`, borderRadius: 4, padding: '1px 6px',
                    }}>
                      {m.safety}
                    </span>
                    {selected && <span style={{ color: safetyColor, fontSize: 14 }}>✓</span>}
                  </button>
                );
              })}
            </div>

            {error && (
              <div style={{
                background: 'var(--red-dim)', border: '1px solid rgba(255,77,106,0.3)',
                borderRadius: 8, padding: '10px 12px', color: 'var(--red)',
                fontSize: 12, marginBottom: 14,
              }}>{error}</div>
            )}

            <button
              onClick={generate} disabled={loading}
              className="btn btn-primary"
              style={{ width: '100%', justifyContent: 'center', padding: '13px', fontSize: 14, fontWeight: 700 }}
            >
              {loading
                ? <><SpinIcon /> Generating {numSlips} slips...</>
                : <>{cfg.icon} Generate {numSlips} {cfg.label} Slips</>
              }
            </button>

            <div style={{ marginTop: 12, padding: '10px 12px', background: 'var(--bg-elevated)', borderRadius: 8, fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.6 }}>
              ⚠️ This is a statistical analysis tool, not a guaranteed-win system. Always gamble responsibly. 18+
            </div>
          </div>

          {/* ── RIGHT PANEL: Results ───────────────────── */}
          <div style={{ overflowY: 'auto', padding: '20px 24px' }}>
            {!result && !loading && <EmptySlipsState />}

            {loading && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                {[...Array(numSlips > 3 ? 3 : numSlips)].map((_, i) => (
                  <div key={i} className="skeleton" style={{ height: 200, borderRadius: 'var(--radius-lg)' }} />
                ))}
              </div>
            )}

            {result && !loading && (
              <>
                {/* Validation warnings */}
                {result.validation?.warnings?.map((w, i) => (
                  <div key={i} style={{
                    background: 'rgba(245,166,35,0.1)', border: '1px solid rgba(245,166,35,0.3)',
                    borderRadius: 8, padding: '10px 14px', marginBottom: 12,
                    fontSize: 12, color: 'var(--amber)',
                  }}>{w}</div>
                ))}

                {/* Session summary */}
                <SessionSummary
                  total={result.total_generated}
                  targetOdds={parseFloat(targetOdds)}
                  diversityScore={result.session_diversity_score}
                  engineMode={engineMode}
                />

                {/* Slips */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16, marginTop: 16 }}>
                  {result.slips.map((slip, i) => (
                    <div key={i} className="animate-in" style={{ animationDelay: `${i * 60}ms` }}>
                      <SlipCard slip={slip} index={i} />
                    </div>
                  ))}
                </div>

                {result.slips.length === 0 && (
                  <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--text-muted)' }}>
                    <div style={{ fontSize: 40, marginBottom: 12 }}>🔍</div>
                    <h3 style={{ color: 'var(--text-primary)', marginBottom: 8 }}>No slips generated</h3>
                    <p style={{ fontSize: 13 }}>Try lowering the target odds, reducing min confidence, or switching to Balanced mode.</p>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

// ─── SUB COMPONENTS ──────────────────────────────────────────

function SessionSummary({ total, targetOdds, diversityScore, engineMode }: {
  total: number; targetOdds: number; diversityScore: number; engineMode: string;
}) {
  const cfg = ENGINE_CONFIG[engineMode as EngineMode];
  return (
    <div style={{
      display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10,
    }}>
      {[
        { label: 'Slips Generated', value: total, color: cfg.color },
        { label: 'Target Odds', value: `${targetOdds.toFixed(2)}x`, color: 'var(--amber)' },
        { label: 'Diversity Score', value: `${(diversityScore * 100).toFixed(0)}%`, color: 'var(--purple)' },
        { label: 'Engine', value: engineMode, color: cfg.color },
      ].map(s => (
        <div key={s.label} className="card" style={{ padding: '12px 14px' }}>
          <div style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 4 }}>{s.label}</div>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 16, fontWeight: 800, color: s.color }}>{s.value}</div>
        </div>
      ))}
    </div>
  );
}

function SlipCard({ slip, index }: { slip: GeneratedSlip; index: number }) {
  const [expanded, setExpanded] = useState(index === 0);
  const cfg = ENGINE_CONFIG[slip.engine_mode as EngineMode] || ENGINE_CONFIG.SAFE;
  const safetyColor = slip.safety_score >= 75 ? 'var(--green)' : slip.safety_score >= 62 ? 'var(--amber)' : 'var(--red)';
  const corrColor = slip.correlation_risk <= 0.2 ? 'var(--green)' : slip.correlation_risk <= 0.4 ? 'var(--amber)' : 'var(--red)';

  return (
    <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
      {/* Header */}
      <div
        onClick={() => setExpanded(e => !e)}
        style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '14px 18px', cursor: 'pointer',
          background: slip.target_reached ? `${cfg.color}0a` : 'transparent',
          borderBottom: expanded ? '1px solid var(--border)' : 'none',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{
            width: 32, height: 32, borderRadius: 8,
            background: `${cfg.color}20`, border: `1px solid ${cfg.border}`,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontFamily: 'var(--font-mono)', fontSize: 13, fontWeight: 800, color: cfg.color,
          }}>
            #{slip.slip_index}
          </div>
          <div>
            <div style={{ fontSize: 13, fontWeight: 700 }}>
              {slip.legs.length} leg{slip.legs.length !== 1 ? 's' : ''}
              <span style={{ color: 'var(--text-muted)', fontWeight: 400, marginLeft: 6 }}>·</span>
              <span style={{ color: slip.target_reached ? cfg.color : 'var(--amber)', marginLeft: 6, fontSize: 13 }}>
                {slip.target_reached ? '✓ Target reached' : '⚠ Below target'}
              </span>
            </div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              Diversity: {(slip.diversity_score * 100).toFixed(0)}%
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <ScorePill label="Safety" value={`${slip.safety_score.toFixed(0)}%`} color={safetyColor} />
          <ScorePill label="Corr. Risk" value={`${(slip.correlation_risk * 100).toFixed(0)}%`} color={corrColor} />
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>Odds</div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 20, fontWeight: 800, color: 'var(--amber)' }}>
              {slip.combined_odds.toFixed(3)}
            </div>
          </div>
          <span style={{ color: 'var(--text-muted)', fontSize: 16 }}>{expanded ? '▲' : '▼'}</span>
        </div>
      </div>

      {/* Warnings */}
      {expanded && slip.warnings.length > 0 && (
        <div style={{ padding: '8px 18px', background: 'rgba(245,166,35,0.06)', borderBottom: '1px solid var(--border)' }}>
          {slip.warnings.map((w, i) => (
            <div key={i} style={{ fontSize: 11, color: 'var(--amber)', marginBottom: i < slip.warnings.length - 1 ? 3 : 0 }}>
              {w}
            </div>
          ))}
        </div>
      )}

      {/* Legs */}
      {expanded && (
        <div style={{ padding: '10px 18px 14px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {slip.legs.map((leg, i) => (
              <LegRow key={i} leg={leg} index={i} />
            ))}
          </div>

          {/* Odds calculator */}
          <div style={{
            marginTop: 14, padding: '12px 14px',
            background: 'var(--bg-elevated)', borderRadius: 'var(--radius)',
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          }}>
            <div style={{ display: 'flex', gap: 24 }}>
              {[1, 5, 10, 25, 50].map(stake => (
                <div key={stake} style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 2 }}>£{stake}</div>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: 13, fontWeight: 700, color: 'var(--green)' }}>
                    £{(stake * slip.combined_odds).toFixed(2)}
                  </div>
                </div>
              ))}
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>Potential return on £10</div>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: 18, fontWeight: 800, color: 'var(--green)' }}>
                £{(10 * slip.combined_odds).toFixed(2)}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function LegRow({ leg, index }: { leg: GeneratedSlip['legs'][0]; index: number }) {
  const confColor = leg.confidence >= 78 ? 'var(--green)' : leg.confidence >= 65 ? 'var(--accent)' : 'var(--amber)';
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 12,
      background: 'var(--bg-elevated)',
      border: '1px solid var(--border)',
      borderRadius: 8, padding: '10px 14px',
    }}>
      <div style={{
        width: 24, height: 24, borderRadius: '50%',
        background: 'rgba(79,127,255,0.15)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: 11, fontWeight: 700, color: 'var(--accent-bright)', flexShrink: 0,
      }}>{index + 1}</div>

      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {leg.home_team} vs {leg.away_team}
        </div>
        <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--accent-bright)' }}>
          {leg.selection}
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
        <div style={{
          background: `${confColor}18`, border: `1px solid ${confColor}44`,
          borderRadius: 6, padding: '3px 8px',
          fontFamily: 'var(--font-mono)', fontSize: 11, fontWeight: 700, color: confColor,
        }}>
          {leg.confidence.toFixed(0)}%
        </div>
        <div style={{
          background: 'var(--amber-dim)', border: '1px solid rgba(245,166,35,0.3)',
          borderRadius: 6, padding: '3px 10px',
          fontFamily: 'var(--font-mono)', fontSize: 13, fontWeight: 800, color: 'var(--amber)',
        }}>
          {leg.odds.toFixed(2)}
        </div>
      </div>
    </div>
  );
}

function ScorePill({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div style={{ textAlign: 'center' }}>
      <div style={{ fontSize: 9, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 2 }}>{label}</div>
      <div style={{ fontFamily: 'var(--font-mono)', fontSize: 12, fontWeight: 700, color }}>{value}</div>
    </div>
  );
}

function EmptySlipsState() {
  return (
    <div style={{ textAlign: 'center', padding: '80px 20px', color: 'var(--text-muted)' }}>
      <div style={{ fontSize: 56, marginBottom: 20 }}>🎯</div>
      <h3 style={{ fontSize: 18, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 8 }}>
        Configure & Generate Slips
      </h3>
      <p style={{ fontSize: 13, maxWidth: 380, margin: '0 auto', lineHeight: 1.7 }}>
        Select your engine mode, set target odds, choose markets, and the system will build
        statistically independent, correlation-filtered, diversified betting slips.
      </p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, maxWidth: 400, margin: '24px auto 0' }}>
        {[
          { icon: '🛡️', text: 'Correlation detection prevents dangerous picks' },
          { icon: '🎲', text: 'Anti-duplication across multiple slips' },
          { icon: '📊', text: 'Confidence calibrated from historical data' },
        ].map(f => (
          <div key={f.text} style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 10, padding: '12px 10px' }}>
            <div style={{ fontSize: 22, marginBottom: 6 }}>{f.icon}</div>
            <div style={{ fontSize: 11, lineHeight: 1.5 }}>{f.text}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── SMALL HELPERS ───────────────────────────────────────────

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div style={{
      fontSize: 10, fontWeight: 700, color: 'var(--text-muted)',
      textTransform: 'uppercase', letterSpacing: '0.08em',
      marginBottom: 8,
    }}>{children}</div>
  );
}

function SpinIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"
      style={{ animation: 'spin 1s linear infinite' }}>
      <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" />
    </svg>
  );
}

const controlBtn: React.CSSProperties = {
  width: 28, height: 28, borderRadius: 6,
  background: 'var(--bg-elevated)', border: '1px solid var(--border)',
  color: 'var(--text-muted)', cursor: 'pointer',
  display: 'flex', alignItems: 'center', justifyContent: 'center',
  fontSize: 16, fontWeight: 700,
};
