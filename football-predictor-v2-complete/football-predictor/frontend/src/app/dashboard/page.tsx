'use client';

import { useState, useEffect } from 'react';
import { Sidebar } from '@/components/layout/Sidebar';
import { PredictionCard } from '@/components/predictions/PredictionCard';
import { StatsOverview } from '@/components/dashboard/StatsOverview';
import { LiveMatchBanner } from '@/components/dashboard/LiveMatchBanner';
import { BetSlipPanel } from '@/components/dashboard/BetSlipPanel';
import { FilterBar } from '@/components/dashboard/FilterBar';
import type { Prediction, FixtureFilters } from '@/types';

export default function DashboardPage() {
  const [predictions, setPredictions] = useState<Prediction[]>([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState<FixtureFilters>({ date: todayStr() });
  const [betSlipOpen, setBetSlipOpen] = useState(false);
  const [betSlip, setBetSlip] = useState<{ predictionId: string; market: string; odds: number; label: string }[]>([]);

  useEffect(() => {
    loadPredictions();
  }, [filters]);

  async function loadPredictions() {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (filters.date) params.set('date', filters.date);
      if (filters.minConfidence) params.set('minConfidence', String(filters.minConfidence));
      if (filters.market) params.set('market', filters.market);

      const res = await fetch(`/api/predictions?${params}`);
      const json = await res.json();
      setPredictions(json.data || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  function addToBetSlip(predictionId: string, market: string, odds: number, label: string) {
    const exists = betSlip.find(b => b.predictionId === predictionId && b.market === market);
    if (exists) {
      setBetSlip(b => b.filter(x => !(x.predictionId === predictionId && x.market === market)));
    } else {
      setBetSlip(b => [...b, { predictionId, market, odds, label }]);
      setBetSlipOpen(true);
    }
  }

  const todayPredictions = predictions.filter(p =>
    new Date(p.fixture.kickoffAt).toDateString() === new Date().toDateString()
  );

  const highConfidence = predictions.filter(p => p.topPickConfidence >= 75).length;
  const avgConfidence = predictions.length
    ? Math.round(predictions.reduce((s, p) => s + p.topPickConfidence, 0) / predictions.length)
    : 0;

  return (
    <div className="flex h-screen overflow-hidden" style={{ background: 'var(--bg-base)' }}>
      <Sidebar />

      <main className="flex-1 overflow-y-auto">
        {/* Header */}
        <div style={{
          borderBottom: '1px solid var(--border)',
          background: 'var(--bg-surface)',
          padding: '18px 28px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          position: 'sticky',
          top: 0,
          zIndex: 10,
        }}>
          <div>
            <h1 style={{ fontSize: 20, fontWeight: 700, marginBottom: 2 }}>
              Today's Predictions
            </h1>
            <p style={{ color: 'var(--text-muted)', fontSize: 13 }}>
              {new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
            </p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <button
              onClick={() => setBetSlipOpen(o => !o)}
              className="btn btn-ghost"
              style={{ position: 'relative' }}
            >
              <BetSlipIcon />
              Bet Slip
              {betSlip.length > 0 && (
                <span style={{
                  position: 'absolute', top: -6, right: -6,
                  background: 'var(--accent)', color: 'white',
                  borderRadius: '50%', width: 18, height: 18,
                  fontSize: 10, fontWeight: 700,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}>
                  {betSlip.length}
                </span>
              )}
            </button>
            <button onClick={loadPredictions} className="btn btn-primary">
              <RefreshIcon />
              Refresh
            </button>
          </div>
        </div>

        <div style={{ padding: '24px 28px', maxWidth: 1400 }}>
          {/* Stats row */}
          <StatsOverview
            total={predictions.length}
            highConfidence={highConfidence}
            avgConfidence={avgConfidence}
            loading={loading}
          />

          {/* Live matches */}
          <LiveMatchBanner />

          {/* Filters */}
          <FilterBar filters={filters} onChange={setFilters} />

          {/* Predictions grid */}
          {loading ? (
            <PredictionSkeleton />
          ) : predictions.length === 0 ? (
            <EmptyState />
          ) : (
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(380px, 1fr))',
              gap: 16,
              marginTop: 20,
            }}>
              {predictions.map((pred, i) => (
                <div key={pred.id} style={{ animationDelay: `${i * 40}ms` }} className="animate-in">
                  <PredictionCard
                    prediction={pred}
                    onAddToBetSlip={addToBetSlip}
                    betSlip={betSlip}
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      </main>

      {/* Bet slip panel */}
      {betSlipOpen && (
        <BetSlipPanel
          items={betSlip}
          predictions={predictions}
          onRemove={(predId, market) =>
            setBetSlip(b => b.filter(x => !(x.predictionId === predId && x.market === market)))
          }
          onClose={() => setBetSlipOpen(false)}
          onClear={() => setBetSlip([])}
        />
      )}
    </div>
  );
}

function todayStr() {
  return new Date().toISOString().split('T')[0];
}

function PredictionSkeleton() {
  return (
    <div style={{
      display: 'grid',
      gridTemplateColumns: 'repeat(auto-fill, minmax(380px, 1fr))',
      gap: 16,
      marginTop: 20,
    }}>
      {[...Array(6)].map((_, i) => (
        <div key={i} className="skeleton" style={{ height: 260, borderRadius: 'var(--radius-lg)' }} />
      ))}
    </div>
  );
}

function EmptyState() {
  return (
    <div style={{ textAlign: 'center', padding: '80px 20px', color: 'var(--text-muted)' }}>
      <div style={{ fontSize: 48, marginBottom: 16 }}>⚽</div>
      <h3 style={{ fontSize: 18, fontWeight: 600, marginBottom: 8, color: 'var(--text-primary)' }}>
        No predictions yet
      </h3>
      <p>Predictions will appear once fixtures are analyzed</p>
    </div>
  );
}

function BetSlipIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M9 11l3 3L22 4"/>
      <path d="M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11"/>
    </svg>
  );
}

function RefreshIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
      <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/>
      <path d="M3 3v5h5"/>
    </svg>
  );
}
