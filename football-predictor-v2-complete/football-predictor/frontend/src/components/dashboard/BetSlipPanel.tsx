'use client';

import { useState } from 'react';
import type { Prediction } from '@/types';

interface SlipItem {
  predictionId: string;
  market: string;
  odds: number;
  label: string;
}

interface Props {
  items: SlipItem[];
  predictions: Prediction[];
  onRemove: (predictionId: string, market: string) => void;
  onClose: () => void;
  onClear: () => void;
}

export function BetSlipPanel({ items, predictions, onRemove, onClose, onClear }: Props) {
  const [stake, setStake] = useState('');

  const totalOdds = items.reduce((acc, item) => acc * item.odds, 1);
  const stakeNum = parseFloat(stake) || 0;
  const potential = stakeNum * totalOdds;

  return (
    <div style={{
      width: 320,
      minWidth: 320,
      background: 'var(--bg-surface)',
      borderLeft: '1px solid var(--border)',
      display: 'flex',
      flexDirection: 'column',
      height: '100vh',
      position: 'sticky',
      top: 0,
    }}>
      {/* Header */}
      <div style={{
        padding: '18px 20px',
        borderBottom: '1px solid var(--border)',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      }}>
        <div>
          <h2 style={{ fontSize: 15, fontWeight: 700, marginBottom: 2 }}>Bet Slip</h2>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{items.length} selection{items.length !== 1 ? 's' : ''}</div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          {items.length > 0 && (
            <button onClick={onClear} className="btn btn-ghost" style={{ padding: '6px 10px', fontSize: 12 }}>
              Clear
            </button>
          )}
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: 18, lineHeight: 1 }}>
            ✕
          </button>
        </div>
      </div>

      {/* Items */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '14px 16px' }}>
        {items.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--text-muted)' }}>
            <div style={{ fontSize: 32, marginBottom: 10 }}>📋</div>
            <p style={{ fontSize: 13 }}>Click any market on a prediction card to add to your slip</p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {items.map(item => {
              const pred = predictions.find(p => p.id === item.predictionId);
              return (
                <BetSlipItem
                  key={`${item.predictionId}-${item.market}`}
                  item={item}
                  prediction={pred}
                  onRemove={() => onRemove(item.predictionId, item.market)}
                />
              );
            })}
          </div>
        )}
      </div>

      {/* Footer calculator */}
      {items.length > 0 && (
        <div style={{
          padding: '16px',
          borderTop: '1px solid var(--border)',
          background: 'var(--bg-elevated)',
        }}>
          {/* Total odds */}
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              {items.length > 1 ? 'Accumulator Odds' : 'Odds'}
            </span>
            <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, fontSize: 16, color: 'var(--amber)' }}>
              {totalOdds.toFixed(3)}
            </span>
          </div>

          {/* Stake input */}
          <div style={{ marginBottom: 12 }}>
            <label style={{ fontSize: 11, color: 'var(--text-muted)', display: 'block', marginBottom: 5 }}>
              Stake (£)
            </label>
            <input
              type="number"
              value={stake}
              onChange={e => setStake(e.target.value)}
              placeholder="0.00"
              className="input"
              style={{ fontFamily: 'var(--font-mono)', fontWeight: 600 }}
            />
          </div>

          {/* Potential return */}
          <div style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius)',
            padding: '12px 14px',
            marginBottom: 12,
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Potential Return</span>
              <span style={{
                fontFamily: 'var(--font-mono)', fontWeight: 800, fontSize: 18,
                color: potential > 0 ? 'var(--green)' : 'var(--text-dim)',
              }}>
                {potential > 0 ? `£${potential.toFixed(2)}` : '—'}
              </span>
            </div>
            {stakeNum > 0 && potential > 0 && (
              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                Profit: £{(potential - stakeNum).toFixed(2)} ({((totalOdds - 1) * 100).toFixed(0)}% ROI)
              </div>
            )}
          </div>

          <button className="btn btn-primary" style={{ width: '100%', justifyContent: 'center' }}>
            Place Bet
          </button>

          <p style={{ fontSize: 10, color: 'var(--text-dim)', textAlign: 'center', marginTop: 8 }}>
            For informational purposes only. Please gamble responsibly.
          </p>
        </div>
      )}
    </div>
  );
}

function BetSlipItem({
  item,
  prediction,
  onRemove,
}: {
  item: SlipItem;
  prediction?: Prediction;
  onRemove: () => void;
}) {
  return (
    <div style={{
      background: 'var(--bg-card)',
      border: '1px solid var(--border)',
      borderRadius: 'var(--radius)',
      padding: '10px 12px',
      position: 'relative',
    }}>
      <button
        onClick={onRemove}
        style={{
          position: 'absolute', top: 8, right: 8,
          background: 'none', border: 'none',
          color: 'var(--text-dim)', cursor: 'pointer', fontSize: 12, lineHeight: 1,
        }}
      >✕</button>

      {prediction && (
        <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 4 }}>
          {prediction.fixture.homeTeam.name} vs {prediction.fixture.awayTeam.name}
        </div>
      )}

      <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 6, paddingRight: 16 }}>
        {item.label}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span className="badge badge-blue" style={{ fontSize: 10 }}>
          {item.market.toUpperCase()}
        </span>
        <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--amber)', fontSize: 15 }}>
          {item.odds.toFixed(2)}
        </span>
      </div>
    </div>
  );
}
