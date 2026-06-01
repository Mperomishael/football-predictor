'use client';

import { useState } from 'react';
import { ReasoningPanel } from '@/components/predictions/ReasoningPanel';
import type { Prediction } from '@/types';

interface Props {
  prediction: Prediction;
  onAddToBetSlip: (predictionId: string, market: string, odds: number, label: string) => void;
  betSlip: { predictionId: string; market: string }[];
}

const MARKETS = [
  { key: 'over15',         label: 'Over 1.5',  confKey: 'over15Confidence',   color: '#22d47a' },
  { key: 'under45',        label: 'Under 4.5', confKey: 'under45Confidence',  color: '#4f7fff' },
  { key: 'over25',         label: 'Over 2.5',  confKey: 'over25Confidence',   color: '#6b96ff' },
  { key: 'btts',           label: 'BTTS',      confKey: 'bttsConfidence',     color: '#9b6dff' },
  { key: 'homeWin',        label: 'Home Win',  confKey: 'homeWinConfidence',  color: '#f5a623' },
  { key: 'awayWin',        label: 'Away Win',  confKey: 'awayWinConfidence',  color: '#ff4d6a' },
  { key: 'doubleChanceHD', label: 'H or D',    confKey: 'doubleChanceHDConf', color: '#22d47a' },
  { key: 'doubleChanceDA', label: 'D or A',    confKey: 'doubleChanceDAConf', color: '#00d4ff' },
  { key: 'dnbHome',        label: 'DNB Home',  confKey: 'dnbHomeConfidence',  color: '#4f7fff' },
  { key: 'dnbAway',        label: 'DNB Away',  confKey: 'dnbAwayConfidence',  color: '#9b6dff' },
] as const;

export function PredictionCard({ prediction, onAddToBetSlip, betSlip }: Props) {
  const [showAll, setShowAll] = useState(false);
  const { fixture } = prediction;

  const kickoff = new Date(fixture.kickoffAt);
  const timeStr = kickoff.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const isLive = fixture.status === 'LIVE' || fixture.status === 'HT';
  const visibleMarkets = showAll ? MARKETS : MARKETS.slice(0, 6);
  const bestOdds = fixture.odds?.[0];

  const confColor = (c: number) =>
    c >= 78 ? 'var(--green)' : c >= 65 ? 'var(--accent-bright)' : c >= 55 ? 'var(--amber)' : 'var(--red)';

  return (
    <div className="card" style={{ transition: 'border-color 0.2s, transform 0.18s' }}
      onMouseEnter={e => { (e.currentTarget as HTMLElement).style.cssText += ';border-color:var(--border-bright);transform:translateY(-2px)'; }}
      onMouseLeave={e => { (e.currentTarget as HTMLElement).style.cssText += ';border-color:var(--border);transform:translateY(0)'; }}
    >
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {fixture.competition.logo && <img src={fixture.competition.logo} alt="" style={{ width: 14, height: 14, objectFit: 'contain' }} />}
          <span style={{ fontSize: 10, color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>{fixture.competition.name}</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {isLive && <><div className="live-pulse" /><span style={{ fontSize: 10, color: 'var(--red)', fontWeight: 700 }}>LIVE</span></>}
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--text-muted)' }}>{timeStr}</span>
        </div>
      </div>

      {/* Teams */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, gap: 6 }}>
        <TeamDisplay team={fixture.homeTeam} />
        <div style={{ textAlign: 'center', flex: '0 0 auto' }}>
          {fixture.homeScore != null
            ? <div style={{ fontFamily: 'var(--font-mono)', fontSize: 20, fontWeight: 800 }}>{fixture.homeScore}–{fixture.awayScore}</div>
            : <div style={{ fontSize: 12, color: 'var(--text-dim)', fontWeight: 600 }}>vs</div>
          }
          {prediction.predictedHomeGoals != null && (
            <div style={{ fontSize: 9, color: 'var(--text-muted)', marginTop: 1 }}>
              xG {prediction.predictedHomeGoals.toFixed(1)}-{prediction.predictedAwayGoals?.toFixed(1)}
            </div>
          )}
        </div>
        <TeamDisplay team={fixture.awayTeam} align="right" />
      </div>

      {/* Top Pick */}
      <div style={{
        background: 'linear-gradient(135deg, rgba(79,127,255,0.12), rgba(79,127,255,0.04))',
        border: '1px solid rgba(79,127,255,0.2)', borderRadius: 'var(--radius)',
        padding: '9px 13px', marginBottom: 12,
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      }}>
        <div>
          <div style={{ fontSize: 9, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 2 }}>Top Pick</div>
          <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--accent-bright)' }}>{prediction.topPick}</div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {prediction.topPickOdds != null && <OddsPill label="Odds" value={prediction.topPickOdds} />}
          {prediction.valueRating != null && Math.abs(prediction.valueRating) >= 2 && <ValueBadge value={prediction.valueRating} />}
          <ConfidenceRing value={prediction.topPickConfidence} />
        </div>
      </div>

      {/* Market bars */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px 14px', marginBottom: 10 }}>
        {visibleMarkets.map(m => {
          const conf = prediction[m.confKey as keyof Prediction] as number;
          if (conf == null) return null;
          const inSlip = betSlip.find(b => b.predictionId === prediction.id && b.market === m.key);
          return (
            <div key={m.key}
              onClick={() => onAddToBetSlip(prediction.id, m.key, 1.9, `${m.label} — ${fixture.homeTeam.name} vs ${fixture.awayTeam.name}`)}
              style={{ cursor: 'pointer', padding: '5px 0' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3 }}>
                <span style={{ fontSize: 11, color: inSlip ? 'var(--accent-bright)' : 'var(--text-muted)', fontWeight: 500 }}>{m.label}</span>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, fontWeight: 700, color: confColor(conf) }}>{conf.toFixed(0)}%</span>
              </div>
              <div className="stat-bar">
                <div className="stat-bar-fill" style={{
                  width: `${conf}%`,
                  background: conf >= 65 ? `linear-gradient(90deg,${m.color}88,${m.color})` : 'var(--bg-elevated)',
                  opacity: conf >= 50 ? 1 : 0.4,
                }} />
              </div>
            </div>
          );
        })}
      </div>

      {/* Footer row */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
        <button onClick={() => setShowAll(s => !s)}
          style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: 11, cursor: 'pointer', padding: 0 }}>
          {showAll ? '↑ Fewer' : '↓ All markets'}
        </button>
        {bestOdds && (
          <div style={{ display: 'flex', gap: 5 }}>
            {bestOdds.homeOdds && <OddsPill label="H" value={bestOdds.homeOdds} />}
            {bestOdds.drawOdds && <OddsPill label="D" value={bestOdds.drawOdds} />}
            {bestOdds.awayOdds && <OddsPill label="A" value={bestOdds.awayOdds} />}
          </div>
        )}
      </div>

      {/* Reasoning panel */}
      <ReasoningPanel
        fixtureId={prediction.fixtureId}
        homeTeam={fixture.homeTeam.name}
        awayTeam={fixture.awayTeam.name}
        predictionReasoning={prediction.reasoning}
      />

      {fixture.injuries && fixture.injuries.length > 0 && (
        <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--border)' }}>
          <div style={{ fontSize: 9, color: 'var(--text-muted)', marginBottom: 4, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Injuries</div>
          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
            {fixture.injuries.slice(0, 5).map(inj => (
              <span key={inj.id} className="badge badge-red" style={{ fontSize: 9 }}>{inj.playerName}</span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function TeamDisplay({ team, align = 'left' }: { team: { name: string; logo?: string }; align?: 'left' | 'right' }) {
  return (
    <div style={{ display: 'flex', flexDirection: align === 'right' ? 'row-reverse' : 'row', alignItems: 'center', gap: 7, flex: 1 }}>
      {team.logo
        ? <img src={team.logo} alt={team.name} style={{ width: 28, height: 28, objectFit: 'contain', flexShrink: 0 }} />
        : <div style={{ width: 28, height: 28, borderRadius: '50%', background: 'var(--bg-elevated)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', flexShrink: 0 }}>{team.name.slice(0,2).toUpperCase()}</div>
      }
      <span style={{ fontSize: 12, fontWeight: 600, textAlign: align, maxWidth: 90, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{team.name}</span>
    </div>
  );
}

function ConfidenceRing({ value }: { value: number }) {
  const size = 44, r = 18, circ = 2 * Math.PI * r;
  const color = value >= 78 ? 'var(--green)' : value >= 65 ? 'var(--accent)' : value >= 55 ? 'var(--amber)' : 'var(--red)';
  return (
    <div style={{ position: 'relative', width: size, height: size, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ transform: 'rotate(-90deg)', position: 'absolute' }}>
        <circle cx={size/2} cy={size/2} r={r} fill="none" stroke="var(--bg-elevated)" strokeWidth={3.5} />
        <circle cx={size/2} cy={size/2} r={r} fill="none" stroke={color} strokeWidth={3.5} strokeLinecap="round"
          strokeDasharray={`${circ} ${circ}`} strokeDashoffset={circ - (value/100)*circ}
          style={{ transition: 'stroke-dashoffset 1s ease' }} />
      </svg>
      <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 800, color, position: 'relative', zIndex: 1 }}>{Math.round(value)}</span>
    </div>
  );
}

function OddsPill({ label, value }: { label: string; value: number }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 3, background: 'var(--bg-elevated)', border: '1px solid var(--border)', borderRadius: 5, padding: '2px 7px' }}>
      <span style={{ fontSize: 9, color: 'var(--text-muted)', fontWeight: 600 }}>{label}</span>
      <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, fontWeight: 700, color: 'var(--amber)' }}>{value.toFixed(2)}</span>
    </div>
  );
}

function ValueBadge({ value }: { value: number }) {
  const positive = value > 0;
  return (
    <div style={{ background: positive ? 'var(--green-dim)' : 'var(--red-dim)', border: '1px solid ' + (positive ? 'rgba(34,212,122,0.3)' : 'rgba(255,77,106,0.3)'), borderRadius: 5, padding: '2px 7px' }}>
      <span style={{ fontSize: 9, color: positive ? 'var(--green)' : 'var(--red)', fontWeight: 700 }}>{positive ? '+' : ''}{value.toFixed(1)}%</span>
    </div>
  );
}
