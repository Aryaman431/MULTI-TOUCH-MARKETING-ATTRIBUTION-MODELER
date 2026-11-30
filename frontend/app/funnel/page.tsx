'use client';

import { RefreshCw } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { KpiCard } from '@/components/ui/KpiCard';
import { PageHeader } from '@/components/ui/PageHeader';
import { Skeleton } from '@/components/ui/Skeleton';
import { useAnalytics } from '@/lib/useAnalytics';
import { formatNumber, formatPct } from '@/lib/format';

const DESCRIPTION =
  'Stage-by-stage conversion funnel with step conversion, drop-off and sequence validation.';

/* -------------------------------- Skeletons -------------------------------- */

function LoadingBlock() {
  return (
    <div className="animate-fade-up">
      <PageHeader title="Conversion Funnel" description={DESCRIPTION} />
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-24" />
        ))}
      </div>
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Skeleton className="h-96" />
        <Skeleton className="h-96" />
      </div>
      <Skeleton className="mt-6 h-40" />
    </div>
  );
}

function ErrorBlock({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="animate-fade-up">
      <PageHeader title="Conversion Funnel" description={DESCRIPTION} />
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

export default function FunnelPage() {
  const { analytics, loading, error, refresh } = useAnalytics();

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

  const { funnel } = analytics;
  const stages = funnel.stages;

  /* KPI stage lookup by key with fallbacks to stage name */
  const findStage = (...keys: string[]) => {
    for (const key of keys) {
      const hit = stages.find(
        (s) => s.key === key || s.stage.toLowerCase().includes(key)
      );
      if (hit) return hit;
    }
    return null;
  };
  const visited = findStage('visited', 'visit', 'start');
  const viewed = findStage('viewed', 'product_view', 'product view');
  const cart = findStage('cart', 'add_to_cart', 'add to cart');
  const checkout = findStage('checkout', 'checkout_started');
  const converted = findStage('converted', 'conversion', 'purchase');

  return (
    <div className="animate-fade-up">
      <PageHeader
        title="Conversion Funnel"
        description={`${DESCRIPTION} Dataset: ${analytics.dataset.filename} · ${analytics.dataset.date_min} → ${analytics.dataset.date_max}`}
      />

      {/* KPI row */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
        <KpiCard
          label="Overall conversion"
          value={formatPct(funnel.overall_conversion_rate)}
          sublabel="visit → conversion"
          accent="acid"
        />
        <KpiCard
          label="Visited"
          value={visited ? formatNumber(visited.count) : '—'}
          sublabel={visited ? formatPct(visited.pct_of_total, 1) : 'stage not present'}
          accent="cyan"
        />
        <KpiCard
          label="Product viewed"
          value={viewed ? formatNumber(viewed.count) : '—'}
          sublabel={viewed ? formatPct(viewed.pct_of_total, 1) : 'stage not present'}
          accent="cyan"
        />
        <KpiCard
          label="Add to cart"
          value={cart ? formatNumber(cart.count) : '—'}
          sublabel={cart ? formatPct(cart.pct_of_total, 1) : 'stage not present'}
        />
        <KpiCard
          label="Checkout started"
          value={checkout ? formatNumber(checkout.count) : '—'}
          sublabel={checkout ? formatPct(checkout.pct_of_total, 1) : 'stage not present'}
          accent="blue"
        />
        <KpiCard
          label="Converted"
          value={converted ? formatNumber(converted.count) : '—'}
          sublabel={converted ? formatPct(converted.pct_of_total, 1) : 'stage not present'}
          accent="acid"
        />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Visual funnel */}
        <Card
          title="Funnel stages"
          subtitle={`Width = % of total journeys · ${stages.length} stages`}
        >
          <div className="space-y-5">
            {stages.map((stage, index) => (
              <div key={stage.key || stage.stage} className="flex flex-col items-center">
                {/* stage bar, centered */}
                <div className="flex w-full items-center gap-3">
                  <div className="hidden w-28 shrink-0 text-right text-xs text-muted sm:block">
                    {stage.stage}
                  </div>
                  <div className="relative h-9 w-full">
                    <div
                      className="absolute left-1/2 top-0 h-9 -translate-x-1/2 rounded-md"
                      style={{
                        width: `${Math.max(6, Math.min(100, stage.pct_of_total))}%`,
                        background: `linear-gradient(90deg, rgba(34,211,238,${
                          1 - index * 0.15
                        }), rgba(163,230,53,${1 - index * 0.15}))`,
                      }}
                    >
                      <div className="flex h-full items-center justify-center gap-2 px-2 text-xs font-medium text-background">
                        <span className="font-mono">{formatNumber(stage.count)}</span>
                        <span className="opacity-80">
                          {formatPct(stage.pct_of_total, 1)}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="w-20 shrink-0 text-xs text-dim sm:hidden">
                    {stage.stage}
                  </div>
                </div>
                {/* step conversion + drop-off below */}
                <div className="mt-1 flex w-full flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11px] sm:justify-start sm:pl-[136px]">
                  <span className="text-muted">
                    {index === 0 ? (
                      'entry stage'
                    ) : (
                      <>
                        step conv{' '}
                        <span className="font-mono text-accent">
                          {formatPct(stage.step_conversion_pct, 1)}
                        </span>
                      </>
                    )}
                  </span>
                  {index > 0 ? (
                    <span className="text-muted">
                      drop-off{' '}
                      <span
                        className={
                          stage.drop_off_pct > 50
                            ? 'font-mono text-[#f59e0b]'
                            : 'font-mono text-dim'
                        }
                      >
                        {formatNumber(stage.drop_off)} ({formatPct(stage.drop_off_pct, 1)})
                      </span>
                    </span>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </Card>

        {/* Stage conversion & drop-off table */}
        <Card title="Stage conversion & drop-off" subtitle="Drop-off cells amber when > 50%">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-sm">
              <thead>
                <tr className="border-b border-line text-left text-[11px] uppercase tracking-widest text-dim">
                  <th className="pb-2 font-medium">Stage</th>
                  <th className="pb-2 text-right font-medium">Count</th>
                  <th className="pb-2 text-right font-medium">% of total</th>
                  <th className="pb-2 text-right font-medium">Step conv.</th>
                  <th className="pb-2 text-right font-medium">Drop-off</th>
                  <th className="pb-2 text-right font-medium">Drop-off %</th>
                </tr>
              </thead>
              <tbody>
                {stages.map((stage, index) => (
                  <tr
                    key={stage.key || stage.stage}
                    className="border-b border-line/60 last:border-0"
                  >
                    <td className="py-3 text-foreground">
                      {stage.stage}
                      {index === 0 ? (
                        <span className="ml-2 font-mono text-[10px] text-dim">
                          entry
                        </span>
                      ) : null}
                    </td>
                    <td className="py-3 text-right font-mono text-muted">
                      {formatNumber(stage.count)}
                    </td>
                    <td className="py-3 text-right font-mono text-muted">
                      {formatPct(stage.pct_of_total, 1)}
                    </td>
                    <td className="py-3 text-right font-mono text-accent">
                      {index === 0 ? '—' : formatPct(stage.step_conversion_pct, 1)}
                    </td>
                    <td className="py-3 text-right font-mono text-muted">
                      {index === 0 ? '—' : formatNumber(stage.drop_off)}
                    </td>
                    <td
                      className={
                        index > 0 && stage.drop_off_pct > 50
                          ? 'py-3 text-right font-mono text-[#f59e0b]'
                          : 'py-3 text-right font-mono text-dim'
                      }
                    >
                      {index === 0 ? '—' : formatPct(stage.drop_off_pct, 1)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      {/* Sequence validation */}
      <div className="mt-6">
        <Card
          title="Sequence validation"
          subtitle="Journeys whose event order violates the expected funnel sequence"
        >
          {funnel.inconsistent_journeys === 0 ? (
            <div className="flex items-center gap-3 rounded-lg border border-acid/30 bg-acid/5 px-4 py-3">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-acid/10 font-mono text-xs text-acid">
                ✓
              </span>
              <p className="text-sm text-acid">
                No inconsistent event sequences detected
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-sm text-muted">
                <span className="font-mono text-[#f59e0b]">
                  {formatNumber(funnel.inconsistent_journeys)}
                </span>{' '}
                journeys contain events in an order that does not follow the expected
                funnel sequence (for example a conversion recorded before a product
                view). These rows are retained in the dataset but their stage counts
                may overlap — treat stage totals as approximate.
              </p>
              <div className="rounded-lg border border-line bg-elevated/40 p-4">
                <div className="mb-2 text-[11px] uppercase tracking-widest text-dim">
                  Affected journey ids
                </div>
                <div className="flex flex-wrap gap-2">
                  {(analytics.cleaning?.validation_report?.inconsistent_journey_ids ??
                    analytics.cleaning?.validation_report?.inconsistent_ids ??
                    [])
                    .slice(0, 60)
                    .map((id: string) => (
                      <span
                        key={String(id)}
                        className="rounded border border-line bg-surface px-1.5 py-0.5 font-mono text-xs text-muted"
                      >
                        {String(id)}
                      </span>
                    ))}
                </div>
              </div>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
