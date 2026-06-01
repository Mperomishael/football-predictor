'use client';

import { useState, useEffect } from 'react';
import { Sidebar } from '@/components/layout/Sidebar';
import type { Fixture } from '@/types';

export default function LivePage() {
  const [fixtures, setFixtures] = useState<Fixture[]>([]);
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  useEffect(() => {
    fetchLive();
    const interval = setInterval(fetchLive, 30_000);
    return () => clearInterval(interval);
  }, []);

  async function fetchLive() {
    try {
      const res = await fetch('/api/fixtures?status=LIVE');
      const json = await res.json();
      setFixtures(json.data || []);
      setLastUpdated(new Date());
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden', background: 'var(--bg-base)' }}>
      <Sidebar />
      <main style={{ flex: 1, overflowY: 'auto', padding: '28px' }}>
        <div style={{ maxWidth: 900, margin: '0 auto' }}>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 28 }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
                <div className="live-pulse" />
                <h1 style={{ fontSize: 22, fontWeight: 800 }}>Live Matches</h1>
              </div>
              <p style={{ color: 'var(--text-muted)', fontSize: 14 }}>
                Auto-refreshes every 30 seconds.
                {lastUpdated && (
                  <span> Last updated: {lastUpdated.toLocaleTimeString()}</span>
                )}
              </p>
            </div>
            <button onClick={fetchLive} className="btn btn-ghost">
              ↻ Refresh Now
            </button>
          </div>

          {loading ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {[...Array(4)].map((_, i) => (
                <div key={i} className="skeleton" style={{ height: 120, borderRadius: 'var(--radius-lg)' }} />
              ))}
            </div>
          ) : fixtures.length === 0 ? (
            <div style={{
              textAlign: 'center', padding: '80px 20px',
              color: 'var(--text-muted)',
            }}>
              <div style={{ fontSize: 48, marginBottom: 16 }}>😴</div>
              <h3 style={{ fontSize: 18, fontWeight: 600, marginBottom: 8, color: 'var(--text-primary)' }}>
                No live matches right now
              </h3>
              <p>Check back during match times</p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {fixtures.map(fixture => (
                <LiveMatchCard key={fixture.id} fixture={fixture} />
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

function LiveMatchCard({ fixture }: { fixture: Fixture }) {
  const pred = fixture.prediction;

  return (
    <div className="card" style={{
      borderColor: 'rgba(255,77,106,0.2)',
      background: 'linear-gradient(135deg, rgba(255,77,106,0.04) 0%, var(--bg-card) 100%)',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        {/* League + Status */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {fixture.competition.logo && (
            <img src={fixture.competition.logo} alt="" style={{ width: 18, height: 18, objectFit: 'contain' }} />
          )}
          <span style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>
            {fixture.competition.name}
          </span>
          <span className="badge badge-red">
            {fixture.status === 'HT' ? 'Half Time' : 'Live'}
          </span>
        </div>

        {/* Kick-off time */}
        <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--text-muted)' }}>
          {new Date(fixture.kickoffAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
        </span>
      </div>

      {/* Teams and Score */}
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        marginTop: 16, padding: '0 8px',
      }}>
        {/* Home team */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1 }}>
          {fixture.homeTeam.logo && (
            <img src={fixture.homeTeam.logo} alt="" style={{ width: 36, height: 36, objectFit: 'contain' }} />
          )}
          <span style={{ fontSize: 15, fontWeight: 700 }}>{fixture.homeTeam.name}</span>
        </div>

        {/* Score */}
        <div style={{ textAlign: 'center', padding: '0 24px' }}>
          <div style={{
            fontFamily: 'var(--font-mono)', fontSize: 36, fontWeight: 900,
            color: 'var(--text-primary)', lineHeight: 1,
          }}>
            {fixture.homeScore ?? 0} – {fixture.awayScore ?? 0}
          </div>
          {fixture.htHomeScore !== null && fixture.htHomeScore !== undefined && (
            <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
              HT: {fixture.htHomeScore}–{fixture.htAwayScore}
            </div>
          )}
        </div>

        {/* Away team */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 10, flex: 1 }}>
          <span style={{ fontSize: 15, fontWeight: 700 }}>{fixture.awayTeam.name}</span>
          {fixture.awayTeam.logo && (
            <img src={fixture.awayTeam.logo} alt="" style={{ width: 36, height: 36, objectFit: 'contain' }} />
          )}
        </div>
      </div>

      {/* Prediction insight if available */}
      {pred && (
        <div style={{
          marginTop: 16,
          paddingTop: 14,
          borderTop: '1px solid var(--border)',
          display: 'flex', gap: 20,
        }}>
          <div>
            <div style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 2 }}>TOP PICK</div>
            <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--accent-bright)' }}>{pred.topPick}</div>
          </div>
          <div>
            <div style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 2 }}>CONFIDENCE</div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 13, fontWeight: 700, color: 'var(--green)' }}>
              {pred.topPickConfidence.toFixed(0)}%
            </div>
          </div>
          <div>
            <div style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 2 }}>OVER 2.5</div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 13, fontWeight: 700 }}>
              {pred.over25Confidence.toFixed(0)}%
            </div>
          </div>
          <div>
            <div style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 2 }}>BTTS</div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 13, fontWeight: 700 }}>
              {pred.bttsConfidence.toFixed(0)}%
            </div>
          </div>
        </div>
      )}

      {/* Stats */}
      {fixture.statistics && (
        <div style={{
          marginTop: 14,
          display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12,
        }}>
          {[
            { label: 'Possession', home: fixture.statistics.homePossession, away: fixture.statistics.awayPossession, unit: '%' },
            { label: 'Shots', home: fixture.statistics.homeShots, away: fixture.statistics.awayShots, unit: '' },
            { label: 'On Target', home: fixture.statistics.homeShotsTarget, away: fixture.statistics.awayShotsTarget, unit: '' },
          ].map(stat => stat.home !== undefined && stat.home !== null ? (
            <div key={stat.label} style={{
              background: 'var(--bg-elevated)', borderRadius: 8, padding: '10px 12px',
            }}>
              <div style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 6, textAlign: 'center' }}>
                {stat.label}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 13, fontWeight: 700, minWidth: 28, textAlign: 'right' }}>
                  {stat.home}{stat.unit}
                </span>
                <div style={{ flex: 1, height: 4, borderRadius: 2, background: 'var(--bg-card)', overflow: 'hidden', display: 'flex' }}>
                  <div style={{
                    height: '100%',
                    width: `${stat.home}%`,
                    background: 'var(--accent)',
                  }} />
                </div>
                <div style={{
                  height: 4, borderRadius: 2, background: 'var(--bg-card)', overflow: 'hidden',
                  flex: 1, display: 'flex', justifyContent: 'flex-end',
                }}>
                  <div style={{
                    height: '100%',
                    width: `${stat.away}%`,
                    background: 'var(--red)',
                  }} />
                </div>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 13, fontWeight: 700, minWidth: 28 }}>
                  {stat.away}{stat.unit}
                </span>
              </div>
            </div>
          ) : null)}
        </div>
      )}
    </div>
  );
}
