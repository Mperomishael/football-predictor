'use client';

import { useState, useEffect } from 'react';
import type { Fixture } from '@/types';

export function LiveMatchBanner() {
  const [liveMatches, setLiveMatches] = useState<Fixture[]>([]);

  useEffect(() => {
    fetchLive();
    const interval = setInterval(fetchLive, 30_000);
    return () => clearInterval(interval);
  }, []);

  async function fetchLive() {
    try {
      const res = await fetch('/api/fixtures?status=LIVE');
      const json = await res.json();
      setLiveMatches(json.data || []);
    } catch { /* silent */ }
  }

  if (!liveMatches.length) return null;

  return (
    <div style={{
      background: 'linear-gradient(135deg, rgba(255,77,106,0.08) 0%, rgba(255,77,106,0.03) 100%)',
      border: '1px solid rgba(255,77,106,0.2)',
      borderRadius: 'var(--radius-lg)',
      padding: '12px 18px',
      marginBottom: 20,
      display: 'flex',
      alignItems: 'center',
      gap: 14,
      overflowX: 'auto',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
        <div className="live-pulse" />
        <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--red)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
          Live Now
        </span>
      </div>

      <div style={{ display: 'flex', gap: 12 }}>
        {liveMatches.map(m => (
          <LiveMatchPill key={m.id} match={m} />
        ))}
      </div>
    </div>
  );
}

function LiveMatchPill({ match }: { match: Fixture }) {
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 8,
      background: 'var(--bg-elevated)',
      border: '1px solid var(--border)',
      borderRadius: 8, padding: '6px 12px',
      flexShrink: 0, whiteSpace: 'nowrap',
    }}>
      <span style={{ fontSize: 12, fontWeight: 600 }}>
        {match.homeTeam.name}
      </span>
      <span style={{
        fontFamily: 'var(--font-mono)', fontWeight: 800, fontSize: 14,
        color: 'var(--text-primary)',
        background: 'var(--bg-card)',
        padding: '2px 8px', borderRadius: 4,
      }}>
        {match.homeScore ?? 0} – {match.awayScore ?? 0}
      </span>
      <span style={{ fontSize: 12, fontWeight: 600 }}>
        {match.awayTeam.name}
      </span>
      <span style={{ fontSize: 10, color: 'var(--red)', fontWeight: 700 }}>
        {match.status === 'HT' ? 'HT' : '●'}
      </span>
    </div>
  );
}
