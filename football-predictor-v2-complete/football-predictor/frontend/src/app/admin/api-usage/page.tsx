'use client';

import { useState, useEffect } from 'react';
import { Sidebar } from '@/components/layout/Sidebar';

interface UsageStat {
  provider: string;
  endpoint: string;
  total: number;
  successful: number;
  failed: number;
  avgLatencyMs: number;
  date: string;
}

interface QuotaInfo {
  provider: string;
  used: number;
  limit: number;
  resetAt: string;
}

export default function ApiUsagePage() {
  const [stats, setStats] = useState<UsageStat[]>([]);
  const [quotas, setQuotas] = useState<QuotaInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState<'today' | '7d' | '30d'>('today');

  useEffect(() => { fetchUsage(); }, [period]);

  async function fetchUsage() {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/api-usage?period=${period}`);
      const json = await res.json();
      setStats(json.stats || []);
      setQuotas(json.quotas || []);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }

  const totalCalls = stats.reduce((s, r) => s + r.total, 0);
  const totalFailed = stats.reduce((s, r) => s + r.failed, 0);
  const successRate = totalCalls > 0 ? ((totalCalls - totalFailed) / totalCalls) * 100 : 0;
  const avgLatency = stats.length > 0
    ? stats.reduce((s, r) => s + r.avgLatencyMs, 0) / stats.length
    : 0;

  return (
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden', background: 'var(--bg-base)' }}>
      <Sidebar />
      <main style={{ flex: 1, overflowY: 'auto', padding: '28px' }}>
        <div style={{ maxWidth: 1000, margin: '0 auto' }}>

          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 28 }}>
            <div>
              <h1 style={{ fontSize: 22, fontWeight: 800, marginBottom: 4 }}>📡 API Usage Monitor</h1>
              <p style={{ color: 'var(--text-muted)', fontSize: 14 }}>
                Track API-Football and The Odds API consumption and performance.
              </p>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              {(['today', '7d', '30d'] as const).map(p => (
                <button
                  key={p}
                  onClick={() => setPeriod(p)}
                  style={{
                    background: period === p ? 'rgba(79,127,255,0.15)' : 'var(--bg-elevated)',
                    border: `1px solid ${period === p ? 'var(--accent)' : 'var(--border)'}`,
                    color: period === p ? 'var(--accent-bright)' : 'var(--text-muted)',
                    borderRadius: 8, padding: '7px 14px',
                    fontSize: 13, fontWeight: 600, cursor: 'pointer',
                  }}
                >
                  {p === 'today' ? 'Today' : p === '7d' ? 'Last 7 Days' : 'Last 30 Days'}
                </button>
              ))}
            </div>
          </div>

          {/* Summary stats */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14, marginBottom: 24 }}>
            {[
              { label: 'Total API Calls', value: totalCalls.toLocaleString(), color: 'var(--accent)', icon: '📞' },
              { label: 'Success Rate', value: `${successRate.toFixed(1)}%`, color: 'var(--green)', icon: '✅' },
              { label: 'Failed Calls', value: totalFailed.toLocaleString(), color: 'var(--red)', icon: '❌' },
              { label: 'Avg Latency', value: `${Math.round(avgLatency)}ms`, color: 'var(--amber)', icon: '⚡' },
            ].map(s => (
              <div key={s.label} className="card" style={{ padding: '16px 20px' }}>
                {loading
                  ? <div className="skeleton" style={{ height: 52 }} />
                  : (
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <div>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 5 }}>{s.label}</div>
                        <div style={{ fontFamily: 'var(--font-mono)', fontSize: 24, fontWeight: 800, color: s.color }}>
                          {s.value}
                        </div>
                      </div>
                      <span style={{ fontSize: 22 }}>{s.icon}</span>
                    </div>
                  )}
              </div>
            ))}
          </div>

          {/* Quota meters */}
          <div className="card" style={{ marginBottom: 24 }}>
            <h3 style={{ fontSize: 15, fontWeight: 700, marginBottom: 16 }}>API Quotas</h3>
            {loading ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {[1, 2].map(i => <div key={i} className="skeleton" style={{ height: 70, borderRadius: 8 }} />)}
              </div>
            ) : quotas.length === 0 ? (
              <div style={{ color: 'var(--text-muted)', fontSize: 13, padding: '20px 0' }}>
                No quota data available — quotas are tracked after API calls are made.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {quotas.map(q => {
                  const usedPct = Math.min(100, (q.used / q.limit) * 100);
                  const color = usedPct >= 90 ? 'var(--red)' : usedPct >= 70 ? 'var(--amber)' : 'var(--green)';
                  return (
                    <div key={q.provider} style={{
                      background: 'var(--bg-elevated)',
                      border: '1px solid var(--border)',
                      borderRadius: 'var(--radius)',
                      padding: '14px 18px',
                    }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                        <div style={{ fontSize: 14, fontWeight: 600 }}>{q.provider}</div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 13, color }}>
                            {q.used.toLocaleString()} / {q.limit.toLocaleString()}
                          </span>
                          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                            Resets: {new Date(q.resetAt).toLocaleDateString()}
                          </span>
                        </div>
                      </div>
                      <div className="stat-bar" style={{ height: 8 }}>
                        <div className="stat-bar-fill" style={{ width: `${usedPct}%`, background: color }} />
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 5 }}>
                        <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                          {q.limit - q.used} calls remaining
                        </span>
                        <span style={{ fontSize: 11, color, fontWeight: 600 }}>{usedPct.toFixed(1)}% used</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Breakdown table */}
          <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border)' }}>
              <h3 style={{ fontSize: 15, fontWeight: 700 }}>Endpoint Breakdown</h3>
            </div>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Provider</th>
                  <th>Endpoint</th>
                  <th>Total</th>
                  <th>Success</th>
                  <th>Failed</th>
                  <th>Avg Latency</th>
                  <th>Success Rate</th>
                </tr>
              </thead>
              <tbody>
                {loading
                  ? [...Array(6)].map((_, i) => (
                      <tr key={i}>
                        {[...Array(7)].map((_, j) => (
                          <td key={j}><div className="skeleton" style={{ height: 16, borderRadius: 4 }} /></td>
                        ))}
                      </tr>
                    ))
                  : stats.map((s, i) => {
                      const sr = ((s.successful / s.total) * 100) || 0;
                      return (
                        <tr key={i}>
                          <td>
                            <span className={`badge ${s.provider === 'api-football' ? 'badge-blue' : 'badge-purple'}`}>
                              {s.provider}
                            </span>
                          </td>
                          <td style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--text-muted)' }}>
                            {s.endpoint}
                          </td>
                          <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 600 }}>{s.total}</td>
                          <td style={{ color: 'var(--green)', fontFamily: 'var(--font-mono)' }}>{s.successful}</td>
                          <td style={{ color: s.failed > 0 ? 'var(--red)' : 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                            {s.failed}
                          </td>
                          <td style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}>
                            <span style={{ color: s.avgLatencyMs > 2000 ? 'var(--amber)' : 'var(--text-muted)' }}>
                              {Math.round(s.avgLatencyMs)}ms
                            </span>
                          </td>
                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                              <div className="stat-bar" style={{ width: 60 }}>
                                <div className="stat-bar-fill" style={{
                                  width: `${sr}%`,
                                  background: sr >= 95 ? 'var(--green)' : sr >= 80 ? 'var(--amber)' : 'var(--red)',
                                }} />
                              </div>
                              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--text-muted)' }}>
                                {sr.toFixed(0)}%
                              </span>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
              </tbody>
            </table>
          </div>
        </div>
      </main>
    </div>
  );
}
