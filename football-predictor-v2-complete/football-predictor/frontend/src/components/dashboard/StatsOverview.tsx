'use client';

interface Props {
  total: number;
  highConfidence: number;
  avgConfidence: number;
  loading: boolean;
}

export function StatsOverview({ total, highConfidence, avgConfidence, loading }: Props) {
  const stats = [
    {
      label: "Today's Fixtures",
      value: total,
      icon: '⚽',
      color: 'var(--accent)',
      bg: 'rgba(79,127,255,0.1)',
    },
    {
      label: 'High Confidence (75%+)',
      value: highConfidence,
      icon: '🔥',
      color: 'var(--green)',
      bg: 'var(--green-dim)',
    },
    {
      label: 'Avg Confidence',
      value: avgConfidence ? `${avgConfidence}%` : '—',
      icon: '📊',
      color: 'var(--amber)',
      bg: 'var(--amber-dim)',
    },
    {
      label: 'Value Bets',
      value: '—',
      icon: '💎',
      color: 'var(--purple)',
      bg: 'rgba(155,109,255,0.1)',
    },
  ];

  return (
    <div style={{
      display: 'grid',
      gridTemplateColumns: 'repeat(4, 1fr)',
      gap: 14,
      marginBottom: 24,
    }}>
      {stats.map((stat, i) => (
        <div
          key={i}
          className="card"
          style={{ padding: '16px 20px' }}
        >
          {loading ? (
            <div className="skeleton" style={{ height: 52 }} />
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 6, fontWeight: 500 }}>
                  {stat.label}
                </div>
                <div style={{
                  fontSize: 28, fontWeight: 800,
                  fontFamily: 'var(--font-mono)',
                  color: stat.color,
                  lineHeight: 1,
                }}>
                  {stat.value}
                </div>
              </div>
              <div style={{
                width: 44, height: 44,
                borderRadius: 12,
                background: stat.bg,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 20,
              }}>
                {stat.icon}
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
