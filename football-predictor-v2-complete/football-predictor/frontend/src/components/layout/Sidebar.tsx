'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const NAV_SECTIONS = [
  {
    label: 'PREDICTIONS',
    items: [
      { href: '/dashboard', label: "Today's Picks", icon: '⚽', exact: true },
      { href: '/dashboard/slips', label: 'Slip Generator', icon: '🎯' },
      { href: '/dashboard/live', label: 'Live Matches', icon: '🔴' },
      { href: '/dashboard/accumulators', label: 'Accumulators', icon: '🎰' },
    ],
  },
  {
    label: 'ANALYTICS',
    items: [
      { href: '/dashboard/performance', label: 'Performance', icon: '🧠' },
      { href: '/dashboard/analytics', label: 'Accuracy Charts', icon: '📊' },
      { href: '/dashboard/history', label: 'History', icon: '📋' },
      { href: '/dashboard/leagues', label: 'League Intelligence', icon: '🏆' },
    ],
  },
  {
    label: 'ADMIN',
    items: [
      { href: '/admin', label: 'Overview', icon: '🛠' },
      { href: '/admin/leagues', label: 'Blacklist Leagues', icon: '🚫' },
      { href: '/admin/weights', label: 'Engine Weights', icon: '⚖️' },
      { href: '/admin/api-usage', label: 'API Usage', icon: '📡' },
    ],
  },
];

export function Sidebar() {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);

  function isActive(href: string, exact?: boolean) {
    if (exact) return pathname === href;
    return pathname === href || pathname.startsWith(href + '/');
  }

  return (
    <aside style={{
      width: collapsed ? 60 : 218, minWidth: collapsed ? 60 : 218,
      background: 'var(--bg-surface)', borderRight: '1px solid var(--border)',
      display: 'flex', flexDirection: 'column',
      transition: 'width 0.22s ease, min-width 0.22s ease', overflow: 'hidden',
    }}>
      <div style={{
        padding: collapsed ? '14px 0' : '14px 14px',
        borderBottom: '1px solid var(--border)',
        display: 'flex', alignItems: 'center',
        justifyContent: collapsed ? 'center' : 'space-between', flexShrink: 0,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
          <div style={{
            width: 30, height: 30, borderRadius: 9,
            background: 'linear-gradient(135deg, var(--accent) 0%, var(--purple) 100%)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 15, flexShrink: 0, boxShadow: '0 4px 12px var(--accent-glow)',
          }}>⚽</div>
          {!collapsed && (
            <div>
              <div style={{ fontWeight: 800, fontSize: 14 }}>FootIQ</div>
              <div style={{ fontSize: 9, color: 'var(--text-muted)', letterSpacing: '0.1em' }}>PREDICTION ENGINE v2</div>
            </div>
          )}
        </div>
        {!collapsed && (
          <button onClick={() => setCollapsed(true)}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-dim)', fontSize: 14, padding: 4 }}>←</button>
        )}
      </div>

      {collapsed && (
        <div style={{ display: 'flex', justifyContent: 'center', padding: '8px 0' }}>
          <button onClick={() => setCollapsed(false)}
            style={{
              width: 32, height: 32, borderRadius: 8,
              background: 'var(--bg-elevated)', border: '1px solid var(--border)',
              color: 'var(--text-muted)', cursor: 'pointer', fontSize: 14,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>→</button>
        </div>
      )}

      <nav style={{ flex: 1, padding: collapsed ? '6px 4px' : '8px 8px', overflowY: 'auto' }}>
        {NAV_SECTIONS.map(section => (
          <div key={section.label}>
            {!collapsed && (
              <div style={{ fontSize: 9, fontWeight: 700, color: 'var(--text-dim)', letterSpacing: '0.12em', padding: '12px 8px 5px' }}>
                {section.label}
              </div>
            )}
            {section.items.map(item => {
              const active = isActive(item.href, item.exact);
              return (
                <Link key={item.href} href={item.href} title={collapsed ? item.label : undefined}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 9,
                    padding: collapsed ? '9px 0' : '8px 10px',
                    justifyContent: collapsed ? 'center' : 'flex-start',
                    borderRadius: 8, marginBottom: 2, textDecoration: 'none',
                    fontSize: 13, fontWeight: active ? 600 : 500,
                    color: active ? 'var(--accent-bright)' : 'var(--text-muted)',
                    background: active ? 'rgba(79,127,255,0.12)' : 'transparent',
                    border: '1px solid ' + (active ? 'rgba(79,127,255,0.22)' : 'transparent'),
                  }}>
                  <span style={{ fontSize: 15, flexShrink: 0 }}>{item.icon}</span>
                  {!collapsed && <span style={{ whiteSpace: 'nowrap' }}>{item.label}</span>}
                </Link>
              );
            })}
            {!collapsed && <div style={{ height: 4 }} />}
          </div>
        ))}
      </nav>

      {!collapsed && (
        <div style={{ padding: '10px 12px', borderTop: '1px solid var(--border)', flexShrink: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <div style={{
              width: 30, height: 30, borderRadius: '50%',
              background: 'linear-gradient(135deg, var(--accent) 60%, var(--purple) 100%)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 12, fontWeight: 700, flexShrink: 0,
            }}>A</div>
            <div style={{ flex: 1, overflow: 'hidden' }}>
              <div style={{ fontSize: 12, fontWeight: 600 }}>Admin</div>
              <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>admin@footiq.ai</div>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}
