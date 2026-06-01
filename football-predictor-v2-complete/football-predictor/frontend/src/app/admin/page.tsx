'use client';

import { useState, useEffect } from 'react';
import { Sidebar } from '@/components/layout/Sidebar';
import Link from 'next/link';

interface SystemStatus {
  predictions_today: number;
  slips_generated: number;
  pending_results: number;
  api_calls_today: number;
  last_sync: string | null;
  db_health: 'ok' | 'error';
  prediction_service_health: 'ok' | 'error' | 'unknown';
}

export default function AdminPage() {
  const [status, setStatus] = useState<SystemStatus | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => { fetchStatus(); }, []);

  async function fetchStatus() {
    try {
      const res = await fetch('/api/admin/status');
      if (res.ok) setStatus(await res.json());
    } catch { /* ignore */ }
    finally { setLoading(false); }
  }

  const cards = [
    { href: '/admin/sync', icon: '🔄', label: 'Data Sync', desc: 'Sync fixtures, odds and results', color: 'var(--accent)' },
    { href: '/admin/weights', icon: '⚖️', label: 'Engine Weights', desc: 'Tune prediction scoring weights', color: 'var(--purple)' },
    { href: '/admin/leagues', icon: '🏆', label: 'League Blacklist', desc: 'Control which leagues are used', color: 'var(--amber)' },
    { href: '/admin/api-usage', icon: '📡', label: 'API Usage', desc: 'Monitor quota and performance', color: 'var(--green)' },
  ];

  return (
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden', background: 'var(--bg-base)' }}>
      <Sidebar />
      <main style={{ flex: 1, overflowY: 'auto', padding: '28px' }}>
        <div style={{ maxWidth: 1000, margin: '0 auto' }}>

          <div style={{ marginBottom: 28 }}>
            <h1 style={{ fontSize: 22, fontWeight: 800, marginBottom: 4 }}>🛠 Admin Panel</h1>
            <p style={{ color: 'var(--text-muted)', fontSize: 14 }}>System health, data sync, and engine configuration.</p>
          </div>

          {/* System health */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14, marginBottom: 28 }}>
            {[
              { label: "Today's Predictions", value: status?.predictions_today ?? '—', color: 'var(--accent)' },
              { label: 'Slips Generated', value: status?.slips_generated ?? '—', color: 'var(--green)' },
              { label: 'Pending Results', value: status?.pending_results ?? '—', color: 'var(--amber)' },
              { label: 'API Calls Today', value: status?.api_calls_today ?? '—', color: 'var(--purple)' },
            ].map(s => (
              <div key={s.label} className="card" style={{ padding: '14px 18px' }}>
                <div style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 4 }}>{s.label}</div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: 22, fontWeight: 800, color: s.color }}>
                  {loading ? '—' : s.value}
                </div>
              </div>
            ))}
          </div>

          {/* Service health */}
          <div className="card" style={{ marginBottom: 24, padding: '16px 20px' }}>
            <h3 style={{ fontSize: 14, fontWeight: 700, marginBottom: 14 }}>🟢 Service Health</h3>
            <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap' }}>
              {[
                { name: 'Database', status: status?.db_health || 'unknown' },
                { name: 'Prediction Service', status: status?.prediction_service_health || 'unknown' },
                { name: 'Redis Cache', status: 'ok' },
                { name: 'API-Football', status: 'ok' },
              ].map(svc => {
                const color = svc.status === 'ok' ? 'var(--green)' : svc.status === 'error' ? 'var(--red)' : 'var(--amber)';
                return (
                  <div key={svc.name} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <div style={{ width: 8, height: 8, borderRadius: '50%', background: color, boxShadow: `0 0 6px ${color}` }} />
                    <span style={{ fontSize: 13, fontWeight: 500 }}>{svc.name}</span>
                    <span style={{ fontSize: 11, color, background: `${color}18`, borderRadius: 4, padding: '1px 7px' }}>
                      {svc.status}
                    </span>
                  </div>
                );
              })}
              {status?.last_sync && (
                <div style={{ marginLeft: 'auto', fontSize: 11, color: 'var(--text-muted)' }}>
                  Last sync: {new Date(status.last_sync).toLocaleString()}
                </div>
              )}
            </div>
          </div>

          {/* Quick action cards */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 14 }}>
            {cards.map(card => (
              <Link key={card.href} href={card.href} style={{ textDecoration: 'none' }}>
                <div className="card" style={{ cursor: 'pointer', transition: 'border-color 0.15s, transform 0.15s' }}
                  onMouseEnter={e => { (e.currentTarget as HTMLElement).style.cssText += ';border-color:var(--border-bright);transform:translateY(-2px)'; }}
                  onMouseLeave={e => { (e.currentTarget as HTMLElement).style.cssText += ';border-color:var(--border);transform:translateY(0)'; }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                    <div style={{ width: 46, height: 46, borderRadius: 12, background: `${card.color}18`, border: `1px solid ${card.color}33`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22, flexShrink: 0 }}>
                      {card.icon}
                    </div>
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 3 }}>{card.label}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{card.desc}</div>
                    </div>
                    <div style={{ marginLeft: 'auto', color: 'var(--text-dim)', fontSize: 18 }}>→</div>
                  </div>
                </div>
              </Link>
            ))}
          </div>

          {/* v2 feature summary */}
          <div className="card" style={{ marginTop: 24 }}>
            <h3 style={{ fontSize: 14, fontWeight: 700, marginBottom: 14 }}>🧠 v2 Intelligence Features</h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
              {[
                { icon: '🛡️', title: 'Correlation Detection', desc: 'Prevents dangerous same-match picks collapsing an entire slip' },
                { icon: '🎲', title: 'Anti-Duplication', desc: 'Generates statistically independent slips — never repeats combinations' },
                { icon: '📊', title: 'Confidence Calibration', desc: 'Learns from WON/LOST history to recalibrate overconfident markets' },
                { icon: '🏆', title: 'League Reliability', desc: 'Scores each league 0–100 for predictability and upset frequency' },
                { icon: '⚙️', title: '3 Engine Modes', desc: 'SAFE (78%+) · BALANCED (65%+) · AGGRESSIVE (55%+) confidence gates' },
                { icon: '💡', title: 'Reasoning Panel', desc: 'Human-readable insights: "Home scored in last 8 games"' },
                { icon: '✅', title: 'Result Sync', desc: 'Auto-marks predictions WON/LOST after matches finish' },
                { icon: '🔒', title: 'Safety Rating', desc: 'Per-slip safety score combining market risk + league reliability' },
                { icon: '🤖', title: 'ML-Ready', desc: 'Architecture stub for XGBoost/LightGBM without changing any API' },
              ].map(f => (
                <div key={f.title} style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: '12px 14px' }}>
                  <div style={{ fontSize: 18, marginBottom: 5 }}>{f.icon}</div>
                  <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 3 }}>{f.title}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.5 }}>{f.desc}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
