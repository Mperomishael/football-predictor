'use client';

import { useState, useEffect } from 'react';
import { Sidebar } from '@/components/layout/Sidebar';
import type { Competition } from '@/types';

export default function AdminLeaguesPage() {
  const [leagues, setLeagues] = useState<Competition[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [toggling, setToggling] = useState<string | null>(null);

  useEffect(() => { fetchLeagues(); }, []);

  async function fetchLeagues() {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/leagues');
      const json = await res.json();
      setLeagues(json.data || []);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }

  async function toggleBlacklist(id: string, current: boolean) {
    setToggling(id);
    try {
      await fetch(`/api/admin/leagues/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isBlacklisted: !current }),
      });
      setLeagues(ls => ls.map(l => l.id === id ? { ...l, isBlacklisted: !current } : l));
    } finally {
      setToggling(null);
    }
  }

  const filtered = leagues.filter(l =>
    l.name.toLowerCase().includes(search.toLowerCase()) ||
    l.country.toLowerCase().includes(search.toLowerCase())
  );

  const blacklisted = filtered.filter(l => l.isBlacklisted).length;
  const active = filtered.filter(l => !l.isBlacklisted).length;

  return (
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden', background: 'var(--bg-base)' }}>
      <Sidebar />
      <main style={{ flex: 1, overflowY: 'auto', padding: '28px' }}>
        <div style={{ maxWidth: 900, margin: '0 auto' }}>

          <div style={{ marginBottom: 28 }}>
            <h1 style={{ fontSize: 22, fontWeight: 800, marginBottom: 4 }}>🏆 League Management</h1>
            <p style={{ color: 'var(--text-muted)', fontSize: 14 }}>
              Blacklisted leagues are excluded from prediction generation and the main dashboard.
            </p>
          </div>

          {/* Stats */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 14, marginBottom: 24 }}>
            {[
              { label: 'Total Leagues', value: leagues.length, color: 'var(--accent)' },
              { label: 'Active', value: active, color: 'var(--green)' },
              { label: 'Blacklisted', value: blacklisted, color: 'var(--red)' },
            ].map(s => (
              <div key={s.label} className="card" style={{ padding: '16px 20px' }}>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 4 }}>{s.label}</div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: 28, fontWeight: 800, color: s.color }}>{s.value}</div>
              </div>
            ))}
          </div>

          {/* Search */}
          <input
            type="search"
            placeholder="Search leagues or countries..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="input"
            style={{ marginBottom: 16 }}
          />

          {/* Table */}
          <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>League</th>
                  <th>Country</th>
                  <th>Season</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {loading
                  ? [...Array(8)].map((_, i) => (
                      <tr key={i}>
                        {[...Array(5)].map((_, j) => (
                          <td key={j}><div className="skeleton" style={{ height: 18, borderRadius: 4 }} /></td>
                        ))}
                      </tr>
                    ))
                  : filtered.map(league => (
                      <tr key={league.id}>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            {league.logo
                              ? <img src={league.logo} alt="" style={{ width: 22, height: 22, objectFit: 'contain' }} />
                              : <div style={{ width: 22, height: 22, borderRadius: 4, background: 'var(--bg-elevated)' }} />
                            }
                            <span style={{ fontWeight: 600, fontSize: 13 }}>{league.name}</span>
                          </div>
                        </td>
                        <td style={{ color: 'var(--text-muted)', fontSize: 13 }}>{league.country}</td>
                        <td style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--text-muted)' }}>{league.season}</td>
                        <td>
                          {league.isBlacklisted
                            ? <span className="badge badge-red">Blacklisted</span>
                            : <span className="badge badge-green">Active</span>
                          }
                        </td>
                        <td>
                          <button
                            onClick={() => toggleBlacklist(league.id, league.isBlacklisted)}
                            disabled={toggling === league.id}
                            style={{
                              background: league.isBlacklisted ? 'var(--green-dim)' : 'var(--red-dim)',
                              border: `1px solid ${league.isBlacklisted ? 'rgba(34,212,122,0.3)' : 'rgba(255,77,106,0.3)'}`,
                              color: league.isBlacklisted ? 'var(--green)' : 'var(--red)',
                              borderRadius: 6, padding: '5px 12px',
                              fontSize: 12, fontWeight: 600, cursor: 'pointer',
                              opacity: toggling === league.id ? 0.6 : 1,
                            }}
                          >
                            {toggling === league.id ? '...' : league.isBlacklisted ? 'Activate' : 'Blacklist'}
                          </button>
                        </td>
                      </tr>
                    ))}
              </tbody>
            </table>
            {!loading && filtered.length === 0 && (
              <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
                No leagues found
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
