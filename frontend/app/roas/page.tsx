'use client';

import { useMemo } from 'react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { RefreshCw } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { KpiCard } from '@/components/ui/KpiCard';
import { PageHeader } from '@/components/ui/PageHeader';
import { Skeleton } from '@/components/ui/Skeleton';
import { useAnalytics } from '@/lib/useAnalytics';
import {
  formatCompactINR,
  formatINR,
  formatNumber,
  formatRoas,
} from '@/lib/format';

const AXIS_STROKE = '#1b2635';
const TICK = { fill: '#5f7186', fontSize: 11 };
const TOOLTIP_STYLE = {
  background: '#101926',
  border: '1px solid #1b2635',
  borderRadius: 8,
  color: '#eaf1f8',
  fontSize: 12,
};

const DESCRIPTION =
  'Return on ad spend by month and channel, with allocation assumptions made explicit.';

/* -------------------------------- Skeletons -------------------------------- */

function LoadingBlock() {
  return (
    <div className="animate-fade-up">
      <PageHeader title="ROAS Analytics" description={DESCRIPTION} />
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-24" />
        ))}
      </div>
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Skeleton className="h-80" />
        <Skeleton className="h-80" />
      </div>
      <Skeleton className="mt-6 h-64" />
    </div>
  );
}

function ErrorBlock({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="animate-fade-up">
      <PageHeader title="ROAS Analytics" description={DESCRIPTION} />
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

export default function RoasPage() {
  const { analytics, loading, error, refresh } = useAnalytics();

  const monthly = useMemo(
    () => (analytics ? analytics.roas.monthly.slice(-14) : []),
    [analytics]
  );

  const ranking = useMemo(() => {
    if (!analytics) return [];
    return [...analytics.roas.channels].sort((a, b) => b.roas - a.roas);
  }, [analytics]);

  const maxRoas = useMemo(
    () => Math.max(1, ...ranking.map((c) => c.roas)),
    [ranking]
  );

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

  const { roas } = analytics;

  return (
    <div className="animate-fade-up">
      <PageHeader
        title="ROAS Analytics"
        description={`${DESCRIPTION} Dataset: ${analytics.dataset.filename} · ${analytics.dataset.date_min} → ${analytics.dataset.date_max}`}
      />

      {/* Allocation assumption note */}
      <p className="-mt-4 mb-6 max-w-3xl text-xs text-dim">
        {roas.allocation_note ||
          'Journey revenue and ad spend are split equally across distinct channels in each journey — allocation assumption, not observed channel spend.'}
      </p>

      {/* KPI row */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
        <KpiCard
          label="Overall ROAS"
          value={formatRoas(roas.overall_roas)}
          sublabel="revenue / spend"
          accent="cyan"
        />
        <KpiCard
          label="Total Revenue"
          value={formatINR(roas.total_revenue_inr)}
          sublabel="allocated total"
          accent="acid"
        />
        <KpiCard
          label="Total Ad Spend"
          value={formatINR(roas.total_ad_spend_inr)}
          sublabel="allocated total"
        />
        <KpiCard
          label="Highest ROAS"
          value={roas.highest_roas_channel || '—'}
          sublabel="best channel"
          accent="acid"
        />
        <KpiCard
          label="Lowest ROAS"
          value={roas.lowest_roas_channel || '—'}
          sublabel="weakest channel"
        />
        <KpiCard
          label="Avg Order Value"
          value={formatINR(roas.avg_order_value_inr)}
          sublabel="per conversion"
          accent="blue"
        />
      </div>

      {/* Charts */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card title="Monthly ROAS trend" subtitle="Hollow dots mark partial months">
          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={monthly}
                margin={{ top: 8, right: 16, left: 0, bottom: 0 }}
              >
                <CartesianGrid stroke={AXIS_STROKE} strokeDasharray="3 3" />
                <XAxis
                  dataKey="month"
                  stroke={AXIS_STROKE}
                  tick={TICK}
                  tickLine={false}
                  axisLine={{ stroke: AXIS_STROKE }}
                  interval="preserveStartEnd"
                />
                <YAxis
                  stroke={AXIS_STROKE}
                  tick={TICK}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v: number) => `${Number(v).toFixed(1)}x`}
                  width={44}
                />
                <Tooltip
                  contentStyle={TOOLTIP_STYLE}
                  labelStyle={{ color: '#eaf1f8' }}
                  formatter={
                    ((value: any, _name: any, item: any) => [
                      formatRoas(Number(value)),
                      item?.payload?.partial ? 'ROAS (partial month)' : 'ROAS',
                    ]) as any
                  }
                  animationDuration={600}
                />
                <Line
                  type="monotone"
                  dataKey="roas"
                  name="ROAS"
                  stroke="#22d3ee"
                  strokeWidth={2}
                  connectNulls
                  dot={
                    ((props: any) => (
                      <circle
                        cx={props.cx}
                        cy={props.cy}
                        r={3.5}
                        fill={props.payload?.partial ? '#06090e' : '#22d3ee'}
                        stroke="#22d3ee"
                        strokeWidth={2}
                      />
                    )) as any
                  }
                  activeDot={{ r: 5, fill: '#22d3ee' }}
                  animationDuration={600}
                />
                {roas.overall_roas > 0 ? (
                  <ReferenceLine
                    y={roas.overall_roas}
                    stroke="#5f7186"
                    strokeDasharray="4 4"
                    label={{
                      value: `avg ${formatRoas(roas.overall_roas)}`,
                      position: 'insideTopRight',
                      fill: '#5f7186',
                      fontSize: 10,
                    }}
                  />
                ) : null}
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-5 text-xs text-muted">
            <span className="flex items-center gap-2">
              <span className="size-2.5 rounded-full bg-accent" />
              ROAS
            </span>
            <span className="flex items-center gap-2">
              <span className="size-2.5 rounded-full border-2 border-accent bg-background" />
              Partial month
            </span>
          </div>
        </Card>

        <Card title="Revenue vs advertising spend" subtitle="Monthly, INR">
          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={monthly}
                margin={{ top: 8, right: 16, left: 0, bottom: 0 }}
              >
                <CartesianGrid
                  vertical={false}
                  stroke={AXIS_STROKE}
                  strokeDasharray="3 3"
                />
                <XAxis
                  dataKey="month"
                  stroke={AXIS_STROKE}
                  tick={TICK}
                  tickLine={false}
                  axisLine={{ stroke: AXIS_STROKE }}
                  interval="preserveStartEnd"
                />
                <YAxis
                  stroke={AXIS_STROKE}
                  tick={TICK}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v: number) => formatCompactINR(Number(v))}
                  width={56}
                />
                <Tooltip
                  contentStyle={TOOLTIP_STYLE}
                  labelStyle={{ color: '#eaf1f8' }}
                  cursor={{ fill: 'rgba(255,255,255,0.04)' }}
                  formatter={
                    ((value: any, name: any, item: any) => [
                      formatINR(Number(value)),
                      name === 'revenue_inr' ? 'Revenue' : 'Ad spend',
                      item?.payload?.partial ? '(partial month)' : '',
                    ]) as any
                  }
                  animationDuration={600}
                />
                <Bar
                  dataKey="revenue_inr"
                  name="revenue_inr"
                  fill="#5b8ef8"
                  radius={[3, 3, 0, 0]}
                  maxBarSize={22}
                  animationDuration={600}
                />
                <Line
                  type="monotone"
                  dataKey="ad_spend_inr"
                  name="ad_spend_inr"
                  stroke="#22d3ee"
                  strokeWidth={2}
                  dot={(props: any) => (
                    <circle
                      cx={props.cx}
                      cy={props.cy}
                      r={3}
                      fill={props.payload?.partial ? '#06090e' : '#22d3ee'}
                      stroke="#22d3ee"
                      strokeWidth={2}
                    />
                  )}
                  animationDuration={600}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-5 text-xs text-muted">
            <span className="flex items-center gap-2">
              <span className="size-2.5 rounded-sm bg-blue" />
              Revenue
            </span>
            <span className="flex items-center gap-2">
              <span className="size-2.5 rounded-full bg-accent" />
              Ad spend
            </span>
          </div>
        </Card>
      </div>

      {/* Channel ROAS table */}
      <div className="mt-6">
        <Card
          title="Channel ROAS"
          subtitle={`Highest: ${roas.highest_roas_channel} · Lowest: ${roas.lowest_roas_channel} · bar width relative to max ROAS`}
        >
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b border-line text-left text-[11px] uppercase tracking-widest text-dim">
                  <th className="pb-2 font-medium">Channel</th>
                  <th className="pb-2 text-right font-medium">Journeys</th>
                  <th className="pb-2 text-right font-medium">Allocated revenue</th>
                  <th className="pb-2 text-right font-medium">Allocated spend</th>
                  <th className="pb-2 font-medium">ROAS</th>
                </tr>
              </thead>
              <tbody>
                {ranking.map((c) => {
                  const isHighest = c.channel === roas.highest_roas_channel;
                  const isLowest = c.channel === roas.lowest_roas_channel;
                  return (
                    <tr
                      key={c.channel}
                      className="border-b border-line/60 last:border-0"
                    >
                      <td className="py-3 text-foreground">
                        <span
                          className={
                            isHighest
                              ? 'mr-2 font-mono text-[10px] text-acid'
                              : isLowest
                                ? 'mr-2 font-mono text-[10px] text-[#f59e0b]'
                                : 'mr-2 font-mono text-[10px] text-dim'
                          }
                        >
                          {isHighest ? '▲' : isLowest ? '▼' : '·'}
                        </span>
                        {c.channel}
                      </td>
                      <td className="py-3 text-right font-mono text-muted">
                        {formatNumber(c.journeys)}
                      </td>
                      <td className="py-3 text-right font-mono text-muted">
                        {formatINR(c.revenue_inr)}
                      </td>
                      <td className="py-3 text-right font-mono text-muted">
                        {formatINR(c.ad_spend_inr)}
                      </td>
                      <td className="py-3">
                        <div className="flex items-center gap-3">
                          <div className="h-2 w-full min-w-[80px] max-w-[180px] overflow-hidden rounded-full bg-elevated">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${Math.max(4, (c.roas / maxRoas) * 100)}%`,
                                background: isHighest
                                  ? '#a3e635'
                                  : isLowest
                                    ? '#f59e0b'
                                    : 'linear-gradient(90deg, #22d3ee, #5b8ef8)',
                              }}
                            />
                          </div>
                          <span
                            className={
                              isHighest
                                ? 'shrink-0 font-mono text-acid'
                                : isLowest
                                  ? 'shrink-0 font-mono text-[#f59e0b]'
                                  : 'shrink-0 font-mono text-foreground'
                            }
                          >
                            {formatRoas(c.roas)}
                          </span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </div>
  );
}
