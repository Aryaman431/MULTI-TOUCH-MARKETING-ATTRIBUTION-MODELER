'use client';

import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { clsx } from 'clsx';
import { Lightbulb, RefreshCw } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { KpiCard } from '@/components/ui/KpiCard';
import { PageHeader } from '@/components/ui/PageHeader';
import { Skeleton } from '@/components/ui/Skeleton';
import { useAnalytics } from '@/lib/useAnalytics';
import {
  formatCompactINR,
  formatINR,
  formatNumber,
  formatPct,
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
  'Cross-channel attribution, ROAS and funnel performance across your marketing mix.';

/* -------------------------------- Skeletons -------------------------------- */

function KpiSkeletons() {
  return (
    <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
      {Array.from({ length: 6 }).map((_, i) => (
        <Skeleton key={i} className="h-24" />
      ))}
    </div>
  );
}

function ChartSkeletons() {
  return (
    <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
      <Skeleton className="h-80" />
      <Skeleton className="h-80" />
    </div>
  );
}

function LoadingBlock() {
  return (
    <div className="animate-fade-up">
      <PageHeader title="Overview" description={DESCRIPTION} />
      <KpiSkeletons />
      <ChartSkeletons />
    </div>
  );
}

function ErrorBlock({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="animate-fade-up">
      <PageHeader title="Overview" description={DESCRIPTION} />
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

export default function OverviewPage() {
  const { analytics, loading, error, refresh } = useAnalytics();

  const attributionData = useMemo(() => {
    if (!analytics) return [];
    const markovMap = new Map(
      analytics.markov.attribution.map((a) => [a.channel, a.attribution_pct])
    );
    const shapleyMap = new Map(
      analytics.shapley.attribution.map((a) => [a.channel, a.attribution_pct])
    );
    const channels = Array.from(
      new Set([...markovMap.keys(), ...shapleyMap.keys()])
    );
    return channels.map((channel) => ({
      channel,
      markov: markovMap.get(channel) ?? 0,
      shapley: shapleyMap.get(channel) ?? 0,
    }));
  }, [analytics]);

  const monthly = useMemo(
    () => (analytics ? analytics.roas.monthly.slice(-14) : []),
    [analytics]
  );

  const ranking = useMemo(() => {
    if (!analytics) return [];
    return [...analytics.roas.channels].sort((a, b) => b.roas - a.roas);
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

  const { overview, roas, funnel, journey_distribution: jd, insights } = analytics;

  /* Top 6 converting paths (channel combinations) */
  const topPaths = jd.top_paths.slice(0, 6);
  const maxPathCount = Math.max(1, ...topPaths.map((p) => p.count));

  /* Converting vs non-converting split */
  const splitTotal = Math.max(
    1,
    jd.total_converting + jd.total_non_converting
  );
  const convertingPct = (jd.total_converting / splitTotal) * 100;
  const nonConvertingPct = (jd.total_non_converting / splitTotal) * 100;

  /* Funnel stage bars (pct_of_total is 0–100) */
  const stages = funnel.stages.slice(0, 5);

  /* Top / bottom channels for ranking table */
  const topChannels = ranking.slice(0, 3);
  const bottomChannels =
    ranking.length > 6 ? ranking.slice(-3) : ranking.slice(3, 6);

  const confidenceOf = (value: number) =>
    Math.round(value <= 1 ? value * 100 : value);

  return (
    <div className="animate-fade-up">
      <PageHeader
        title="Overview"
        description={`${DESCRIPTION} Dataset: ${analytics.dataset.filename} · ${analytics.dataset.date_min} → ${analytics.dataset.date_max}`}
      />

      {/* KPI row */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
        <KpiCard
          label="Total Journeys"
          value={formatNumber(overview.total_journeys)}
          sublabel={`${formatNumber(overview.unique_customers)} unique customers`}
          accent="cyan"
        />
        <KpiCard
          label="Conversions"
          value={formatNumber(overview.total_conversions)}
          sublabel={`AOV ${formatINR(overview.avg_order_value_inr)}`}
          accent="acid"
        />
        <KpiCard
          label="Conversion Rate"
          value={formatPct(overview.conversion_rate)}
          sublabel={`${overview.avg_touchpoints.toFixed(1)} avg touchpoints`}
          accent="blue"
        />
        <KpiCard
          label="Revenue"
          value={formatINR(overview.total_revenue_inr)}
          sublabel="total attributed"
          accent="acid"
        />
        <KpiCard
          label="Ad Spend"
          value={formatINR(overview.total_ad_spend_inr)}
          sublabel="total media cost"
        />
        <KpiCard
          label="ROAS"
          value={formatRoas(overview.overall_roas)}
          sublabel="revenue / spend"
          accent="cyan"
        />
      </div>

      {/* Attribution performance */}
      <div className="mt-6">
        <Card
          title="Attribution performance — Markov vs Shapley-style"
          subtitle="Channel contribution share (%)"
        >
          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={attributionData}
                layout="vertical"
                margin={{ top: 4, right: 20, left: 8, bottom: 4 }}
              >
                <CartesianGrid
                  horizontal={false}
                  stroke={AXIS_STROKE}
                  strokeDasharray="3 3"
                />
                <XAxis
                  type="number"
                  stroke={AXIS_STROKE}
                  tick={TICK}
                  tickLine={false}
                  axisLine={{ stroke: AXIS_STROKE }}
                />
                <YAxis
                  type="category"
                  dataKey="channel"
                  width={112}
                  stroke={AXIS_STROKE}
                  tick={TICK}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip
                  contentStyle={TOOLTIP_STYLE}
                  cursor={{ fill: 'rgba(255,255,255,0.04)' }}
                  labelStyle={{ color: '#eaf1f8' }}
                  formatter={
                    ((value: any) => [
                      `${Number(value).toFixed(2)}%`,
                      '',
                    ]) as any
                  }
                  animationDuration={600}
                />
                <Bar
                  dataKey="markov"
                  name="Markov"
                  fill="#22d3ee"
                  radius={[0, 4, 4, 0]}
                  maxBarSize={18}
                  animationDuration={600}
                />
                <Bar
                  dataKey="shapley"
                  name="Shapley"
                  fill="#a3e635"
                  radius={[0, 4, 4, 0]}
                  maxBarSize={18}
                  animationDuration={600}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-5 text-xs text-muted">
            <span className="flex items-center gap-2">
              <span className="size-2.5 rounded-sm bg-accent" />
              Markov removal effect
            </span>
            <span className="flex items-center gap-2">
              <span className="size-2.5 rounded-sm bg-acid" />
              Shapley credit
            </span>
          </div>
        </Card>
      </div>

      {/* Marketing performance */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2 xl:grid-cols-3">
        <Card
          title="Monthly ROAS trend"
          subtitle="Hollow dots mark partial months"
        >
          <div className="h-[260px] w-full">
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
                      item?.payload?.partial ? 'ROAS (partial)' : 'ROAS',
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
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card title="Revenue vs ad spend" subtitle="Monthly, INR">
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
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
                    ((value: any, name: any) => [
                      formatINR(Number(value)),
                      name === 'revenue_inr' ? 'Revenue' : 'Ad spend',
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
                <Bar
                  dataKey="ad_spend_inr"
                  name="ad_spend_inr"
                  fill="#22d3ee"
                  radius={[3, 3, 0, 0]}
                  maxBarSize={22}
                  animationDuration={600}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-5 text-xs text-muted">
            <span className="flex items-center gap-2">
              <span className="size-2.5 rounded-sm bg-blue" />
              Revenue
            </span>
            <span className="flex items-center gap-2">
              <span className="size-2.5 rounded-sm bg-accent" />
              Ad spend
            </span>
          </div>
        </Card>

        <Card
          title="Channel ROAS ranking"
          subtitle={`Best: ${roas.highest_roas_channel} · Worst: ${roas.lowest_roas_channel}`}
          className="lg:col-span-2 xl:col-span-1"
        >
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line text-left text-[11px] uppercase tracking-widest text-dim">
                <th className="pb-2 font-medium">Channel</th>
                <th className="pb-2 text-right font-medium">ROAS</th>
                <th className="pb-2 text-right font-medium">Revenue</th>
              </tr>
            </thead>
            <tbody>
              {topChannels.map((c) => (
                <tr key={c.channel} className="border-b border-line/60">
                  <td className="py-2.5 text-foreground">
                    <span className="mr-2 font-mono text-[10px] text-acid">▲</span>
                    {c.channel}
                  </td>
                  <td className="py-2.5 text-right font-mono text-acid">
                    {formatRoas(c.roas)}
                  </td>
                  <td className="py-2.5 text-right font-mono text-muted">
                    {formatINR(c.revenue_inr)}
                  </td>
                </tr>
              ))}
              {bottomChannels.map((c) => (
                <tr key={c.channel} className="border-b border-line/60 last:border-0">
                  <td className="py-2.5 text-muted">
                    <span className="mr-2 font-mono text-[10px] text-dim">▼</span>
                    {c.channel}
                  </td>
                  <td className="py-2.5 text-right font-mono text-dim">
                    {formatRoas(c.roas)}
                  </td>
                  <td className="py-2.5 text-right font-mono text-dim">
                    {formatINR(c.revenue_inr)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>

      {/* Customer journey distribution */}
      <div className="mt-6">
        <Card
          title="Customer journey distribution"
          subtitle={`Avg touchpoints per journey: ${jd.avg_touchpoints.toFixed(1)}`}
        >
          <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
            <div>
              <div className="mb-3 text-[11px] uppercase tracking-widest text-dim">
                Top channel combinations
              </div>
              <div className="space-y-3">
                {topPaths.map((path) => (
                  <div key={path.path}>
                    <div className="mb-1 flex items-baseline justify-between gap-3 text-xs">
                      <span className="truncate text-foreground" title={path.path}>
                        {path.path}
                      </span>
                      <span className="shrink-0 font-mono text-dim">
                        {formatNumber(path.count)}
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-elevated">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-accent to-acid transition-all duration-500"
                        style={{
                          width: `${Math.max(3, (path.count / maxPathCount) * 100)}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-col justify-between gap-6">
              <div className="grid grid-cols-2 gap-4">
                <div className="rounded-lg border border-line bg-elevated/40 p-4">
                  <div className="text-[11px] uppercase tracking-widest text-muted">
                    Avg touchpoints
                  </div>
                  <div className="mt-2 font-mono text-3xl text-accent">
                    {jd.avg_touchpoints.toFixed(1)}
                  </div>
                </div>
                <div className="rounded-lg border border-line bg-elevated/40 p-4">
                  <div className="text-[11px] uppercase tracking-widest text-muted">
                    Converting journeys
                  </div>
                  <div className="mt-2 font-mono text-3xl text-acid">
                    {formatNumber(jd.total_converting)}
                  </div>
                </div>
              </div>

              <div>
                <div className="mb-2 flex items-baseline justify-between text-[11px] uppercase tracking-widest text-dim">
                  <span>Converting vs non-converting</span>
                  <span className="font-mono">{formatPct(convertingPct, 1)}</span>
                </div>
                <div className="flex h-7 w-full overflow-hidden rounded-md border border-line">
                  <div
                    className="flex items-center justify-center bg-accent/80 text-[10px] font-semibold text-background"
                    style={{ width: `${convertingPct}%` }}
                  >
                    {convertingPct > 18 ? 'Converting' : ''}
                  </div>
                  <div
                    className="flex items-center justify-center bg-elevated text-[10px] text-muted"
                    style={{ width: `${nonConvertingPct}%` }}
                  >
                    {nonConvertingPct > 18 ? 'Non-converting' : ''}
                  </div>
                </div>
                <div className="mt-2 flex justify-between font-mono text-xs text-dim">
                  <span>{formatNumber(jd.total_converting)}</span>
                  <span>{formatNumber(jd.total_non_converting)}</span>
                </div>
              </div>
            </div>
          </div>
        </Card>
      </div>

      {/* Funnel preview */}
      <div className="mt-6">
        <Card
          title="Funnel preview"
          subtitle={`Overall conversion ${formatPct(
            funnel.overall_conversion_rate
          )} · ${formatNumber(funnel.inconsistent_journeys)} inconsistent journeys`}
        >
          <div className="space-y-4">
            {stages.map((stage, index) => (
              <div key={stage.key || stage.stage}>
                <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
                  <span className="text-foreground">{stage.stage}</span>
                  <span className="shrink-0 font-mono text-xs text-dim">
                    {formatNumber(stage.count)}
                    <span className="mx-1.5 text-line">|</span>
                    {formatPct(stage.pct_of_total, 1)}
                  </span>
                </div>
                <div className="h-2.5 overflow-hidden rounded-full bg-elevated">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${Math.max(2, Math.min(100, stage.pct_of_total))}%`,
                      background: 'linear-gradient(90deg, #22d3ee, #a3e635)',
                      opacity: 1 - index * 0.13,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Key insights */}
      <div className="mt-6">
        <Card
          title="Key insights"
          subtitle={`${insights.length} generated from the current dataset`}
        >
          <ul className="space-y-4">
            {insights.slice(0, 4).map((insight) => (
              <li
                key={insight.id}
                className="flex gap-3 rounded-lg border border-line/60 bg-elevated/40 p-4 transition-colors hover:border-line"
              >
                <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md bg-accent/10">
                  <Lightbulb className="size-4 text-accent" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <h4 className="text-sm font-medium text-foreground">
                      {insight.title}
                    </h4>
                    <span className="flex items-center gap-2">
                      <span className="rounded-full border border-line px-2 py-0.5 text-[10px] uppercase tracking-wider text-muted">
                        {insight.category}
                      </span>
                      <span className="rounded-full bg-acid/10 px-2 py-0.5 font-mono text-[10px] text-acid">
                        {confidenceOf(insight.confidence)}%
                      </span>
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm text-muted">{insight.finding}</p>
                  <p className={clsx('mt-2 text-xs text-accent')}>
                    → {insight.recommendation}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
