'use client';

import { useMemo } from 'react';
import { Lightbulb, RefreshCw } from 'lucide-react';
import { clsx } from 'clsx';
import { Card } from '@/components/ui/Card';
import { KpiCard } from '@/components/ui/KpiCard';
import { PageHeader } from '@/components/ui/PageHeader';
import { Skeleton } from '@/components/ui/Skeleton';
import { useAnalytics } from '@/lib/useAnalytics';
import { formatINR, formatNumber, formatPct, formatRoas } from '@/lib/format';

const DESCRIPTION =
  'Correlation-based insights and channel opportunity signals generated from the observed dataset.';

const CAUSALITY_NOTE =
  'Insights are generated from observed data — correlation and attribution, not proven causation.';

/* -------------------------------- Skeletons -------------------------------- */

function LoadingBlock() {
  return (
    <div className="animate-fade-up">
      <PageHeader title="Business Insights" description={DESCRIPTION} />
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-24" />
        ))}
      </div>
      <div className="mt-6 space-y-4">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-32" />
        ))}
      </div>
    </div>
  );
}

function ErrorBlock({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="animate-fade-up">
      <PageHeader title="Business Insights" description={DESCRIPTION} />
      <div className="rounded-lg border border-line bg-surface p-8">
        <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-xl tracking-tight text-foreground">
              Backend unavailable
            </h2>
            <p className="mt-2 font-mono text-sm text-muted">{message}</p>
            <p className="mt-1 text-xs text-dim">
              Start the FastAPI server and confirm NEXT_PUBLIC_API_URL points at it.
            </p>
          </div>
          <button
            type="button"
            onClick={onRetry}
            className="flex items-center gap-2 rounded-md bg-accent px-4 py-2 text-sm font-medium text-background transition-colors hover:bg-accent/90"
          >
            <RefreshCw className="size-4" />
            Retry
          </button>
        </div>
      </div>
    </div>
  );
}

/* ---------------------------------- Page ---------------------------------- */

export default function InsightsPage() {
  const { analytics, loading, error, refresh } = useAnalytics();

  const confidenceOf = (value: number) =>
    Math.round(value <= 1 ? value * 100 : value);

  const confidenceLevel = (value: number): 'high' | 'medium' | 'low' => {
    const pct = confidenceOf(value);
    if (pct >= 75) return 'high';
    if (pct >= 50) return 'medium';
    return 'low';
  };

  const confidenceBadge: Record<'high' | 'medium' | 'low', string> = {
    high: 'bg-acid/10 text-acid',
    medium: 'bg-accent/10 text-accent',
    low: 'bg-elevated text-muted',
  };

  const comparisonRows = useMemo(() => {
    if (!analytics) return [];
    return [...analytics.comparison.channels].sort(
      (a, b) => Math.abs(b.diff_pp) - Math.abs(a.diff_pp)
    );
  }, [analytics]);

  if (error) {
    return <ErrorBlock message={error} onRetry={refresh} />;
  }

  if (!analytics) {
    return loading ? (
      <LoadingBlock />
    ) : (
      <ErrorBlock message="No analytics data available." onRetry={refresh} />
    );
  }

  const { insights, roas, markov } = analytics;
  const topAttribution = markov.attribution[0];
  const highConfidence = insights.filter(
    (i) => confidenceLevel(i.confidence) === 'high'
  ).length;

  return (
    <div className="animate-fade-up">
      <PageHeader
        title="Business Insights"
        description={`${DESCRIPTION} Dataset: ${analytics.dataset.filename} · ${analytics.dataset.date_min} → ${analytics.dataset.date_max}`}
      />

      {/* Causality note */}
      <p className="-mt-4 mb-6 max-w-3xl text-xs text-[#f59e0b]">{CAUSALITY_NOTE}</p>

      {/* KPI row */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <KpiCard
          label="Insights"
          value={formatNumber(insights.length)}
          sublabel="generated from dataset"
          accent="cyan"
        />
        <KpiCard
          label="High confidence"
          value={formatNumber(highConfidence)}
          sublabel={`≥75% confidence`}
          accent="acid"
        />
        <KpiCard
          label="Top attribution channel"
          value={topAttribution?.channel ?? '—'}
          sublabel={
            topAttribution
              ? `${formatPct(topAttribution.attribution_pct, 1)} markov credit`
              : 'no attribution data'
          }
          accent="blue"
        />
        <KpiCard
          label="Top ROAS channel"
          value={roas.highest_roas_channel || '—'}
          sublabel="highest allocated return"
          accent="acid"
        />
      </div>

      {/* Insights list */}
      <div className="mt-6">
        <Card
          title="Insights"
          subtitle={`${insights.length} generated · ${highConfidence} high confidence`}
        >
          {insights.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted">
              No insights generated for this dataset.
            </p>
          ) : (
            <ul className="space-y-4">
              {insights.map((insight) => {
                const level = confidenceLevel(insight.confidence);
                return (
                  <li
                    key={insight.id}
                    className="rounded-lg border border-line/60 bg-elevated/40 p-4 transition-colors hover:border-line"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <h4 className="font-display text-sm tracking-wide text-foreground">
                        {insight.title}
                      </h4>
                      <span className="flex items-center gap-2">
                        <span className="rounded-full border border-accent/40 bg-accent/10 px-2 py-0.5 text-[10px] uppercase tracking-wider text-accent">
                          {insight.category}
                        </span>
                        <span
                          className={clsx(
                            'rounded-full px-2 py-0.5 font-mono text-[10px]',
                            confidenceBadge[level]
                          )}
                        >
                          {level} · {confidenceOf(insight.confidence)}%
                        </span>
                      </span>
                    </div>
                    <p className="mt-2 text-sm text-muted">{insight.finding}</p>
                    <div className="mt-3 flex items-start gap-2 rounded-md bg-acid/5 px-3 py-2">
                      <Lightbulb className="mt-0.5 size-4 shrink-0 text-acid" />
                      <p className="text-sm text-acid">{insight.recommendation}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Monthly performance */}
        <Card title="Monthly performance" subtitle="From ROAS monthly series">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[440px] text-sm">
              <thead>
                <tr className="border-b border-line text-left text-[11px] uppercase tracking-widest text-dim">
                  <th className="pb-2 font-medium">Month</th>
                  <th className="pb-2 text-right font-medium">Revenue</th>
                  <th className="pb-2 text-right font-medium">Spend</th>
                  <th className="pb-2 text-right font-medium">ROAS</th>
                  <th className="pb-2 text-right font-medium">Flag</th>
                </tr>
              </thead>
              <tbody>
                {roas.monthly.map((m) => (
                  <tr
                    key={m.month}
                    className="border-b border-line/60 last:border-0"
                  >
                    <td className="py-2.5 text-foreground">{m.month}</td>
                    <td className="py-2.5 text-right font-mono text-muted">
                      {formatINR(m.revenue_inr)}
                    </td>
                    <td className="py-2.5 text-right font-mono text-muted">
                      {formatINR(m.ad_spend_inr)}
                    </td>
                    <td className="py-2.5 text-right font-mono text-accent">
                      {formatRoas(m.roas)}
                    </td>
                    <td className="py-2.5 text-right">
                      {m.partial ? (
                        <span className="rounded-full border border-[#f59e0b]/40 bg-[#f59e0b]/10 px-2 py-0.5 font-mono text-[10px] uppercase text-[#f59e0b]">
                          partial
                        </span>
                      ) : (
                        <span className="font-mono text-[10px] text-dim">full</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        {/* Channel opportunities */}
        <Card
          title="Channel opportunities"
          subtitle="Markov vs Shapley credit difference (percentage points)"
        >
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead>
                <tr className="border-b border-line text-left text-[11px] uppercase tracking-widest text-dim">
                  <th className="pb-2 font-medium">Channel</th>
                  <th className="pb-2 text-right font-medium">Markov</th>
                  <th className="pb-2 text-right font-medium">Shapley</th>
                  <th className="pb-2 text-right font-medium">Diff (pp)</th>
                  <th className="pb-2 font-medium">Signal</th>
                </tr>
              </thead>
              <tbody>
                {comparisonRows.map((row) => {
                  const positive = row.diff_pp > 0;
                  const nearZero = Math.abs(row.diff_pp) < 0.5;
                  const oneLiner = nearZero
                    ? `Markov and Shapley agree within ${Math.abs(row.diff_pp).toFixed(1)} pp — credit is stable across methods.`
                    : positive
                      ? `Markov assigns ${Math.abs(row.diff_pp).toFixed(1)} pp more credit than Shapley for ${row.channel}.`
                      : `Shapley assigns ${Math.abs(row.diff_pp).toFixed(1)} pp more credit than Markov for ${row.channel}.`;
                  return (
                    <tr
                      key={row.channel}
                      className="border-b border-line/60 last:border-0"
                    >
                      <td className="py-3 text-foreground">{row.channel}</td>
                      <td className="py-3 text-right font-mono text-accent">
                        {formatPct(row.markov_pct, 1)}
                      </td>
                      <td className="py-3 text-right font-mono text-blue">
                        {formatPct(row.shapley_pct, 1)}
                      </td>
                      <td
                        className={
                          nearZero
                            ? 'py-3 text-right font-mono text-dim'
                            : positive
                              ? 'py-3 text-right font-mono text-acid'
                              : 'py-3 text-right font-mono text-[#f59e0b]'
                        }
                      >
                        {positive ? '+' : ''}
                        {row.diff_pp.toFixed(1)}
                      </td>
                      <td className="py-3 text-xs text-muted">{oneLiner}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-[11px] text-dim">
            Differences reflect how each method spreads credit across observed paths —
            they are not budget recommendations.
          </p>
        </Card>
      </div>
    </div>
  );
}
