'use client';

import { useMemo, useState } from 'react';
import { clsx } from 'clsx';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { MessageSquare, RefreshCw, Quote } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { KpiCard } from '@/components/ui/KpiCard';
import { PageHeader } from '@/components/ui/PageHeader';
import { Skeleton } from '@/components/ui/Skeleton';
import { useAnalytics } from '@/lib/useAnalytics';
import { formatNumber, formatPct } from '@/lib/format';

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
  'Where Markov removal effects and Shapley-style credit agree — and where they diverge by percentage points.';

/* -------------------------------- Skeletons -------------------------------- */

function LoadingBlock() {
  return (
    <div className="animate-fade-up">
      <PageHeader title="Model Comparison" description={DESCRIPTION} />
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-24" />
        ))}
      </div>
      <Skeleton className="mt-6 h-80" />
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Skeleton className="h-72" />
        <Skeleton className="h-72" />
      </div>
    </div>
  );
}

function ErrorBlock({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="animate-fade-up">
      <PageHeader title="Model Comparison" description={DESCRIPTION} />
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

type Row = { channel: string; markov_pct: number; shapley_pct: number; diff_pp: number };

export default function ComparisonPage() {
  const { analytics, loading, error, refresh } = useAnalytics();
  const [selected, setSelected] = useState<string[] | null>(null); // null = all
  const [inspectChannel, setInspectChannel] = useState<string>('');

  const rows: Row[] = useMemo(() => {
    if (!analytics) return [];
    return [...(analytics.comparison?.channels ?? [])].sort(
      (a, b) => Math.abs(b.diff_pp) - Math.abs(a.diff_pp)
    );
  }, [analytics]);

  const allChannels = useMemo(() => rows.map((r) => r.channel), [rows]);

  const active = useMemo(() => {
    if (!selected) return rows;
    return rows.filter((r) => selected.includes(r.channel));
  }, [rows, selected]);

  const chartData = useMemo(
    () =>
      [...active]
        .sort((a, b) => b.markov_pct - a.markov_pct)
        .map((r) => ({ channel: r.channel, markov: r.markov_pct, shapley: r.shapley_pct })),
    [active]
  );

  const toggle = (channel: string) => {
    setSelected((prev) => {
      const current = prev ?? allChannels;
      const next = current.includes(channel)
        ? current.filter((c) => c !== channel)
        : [...current, channel];
      return next.length === allChannels.length ? null : next;
    });
  };

  const selectAll = () => setSelected(null);

  if (error) return <ErrorBlock message={error} onRetry={refresh} />;
  if (!analytics) {
    return loading ? (
      <LoadingBlock />
    ) : (
      <ErrorBlock message="No analytics data available." onRetry={refresh} />
    );
  }

  const comparison = analytics.comparison ?? { channels: [], explanations: [] };
  const largest = comparison.largest_disagreement;
  const largestChannel =
    (largest && (largest.channel ?? largest.name)) || rows[0]?.channel || '—';
  const largestDiff =
    typeof largest?.diff_pp === 'number'
      ? largest.diff_pp
      : rows[0]?.diff_pp ?? 0;
  const maxAbsDiff = rows.length ? Math.max(...rows.map((r) => Math.abs(r.diff_pp))) : 0;
  const meanAbsDiff = rows.length
    ? rows.reduce((s, r) => s + Math.abs(r.diff_pp), 0) / rows.length
    : 0;

  // lookup helpers for the inspection card
  const markovAttr = new Map(
    (analytics.markov?.attribution ?? []).map((a) => [a.channel, a] as const)
  );
  const shapleyAttr = new Map(
    (analytics.shapley?.attribution ?? []).map((a) => [a.channel, a] as const)
  );

  const inspected = rows.find((r) => r.channel === inspectChannel) ?? rows[0];
  const inspectedMarkov = inspected ? markovAttr.get(inspected.channel) : undefined;
  const inspectedShapley = inspected ? shapleyAttr.get(inspected.channel) : undefined;

  const explanations: string[] = Array.isArray(comparison.explanations)
    ? comparison.explanations
    : [];

  return (
    <div className="animate-fade-up">
      <PageHeader title="Model Comparison" description={DESCRIPTION} />

      {/* KPI row — only real derived stats */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
        <KpiCard
          label="Largest disagreement"
          value={largestChannel}
          sublabel={`${largestDiff >= 0 ? '+' : ''}${largestDiff.toFixed(2)} pp`}
          accent="cyan"
        />
        <KpiCard
          label="Max |diff|"
          value={`${maxAbsDiff.toFixed(2)} pp`}
          sublabel="across all channels"
          accent="acid"
        />
        <KpiCard
          label="Mean |diff|"
          value={`${meanAbsDiff.toFixed(2)} pp`}
          sublabel={`${rows.length} channels compared`}
        />
      </div>

      {/* Grouped bar chart */}
      <div className="mt-6">
        <Card title="Markov vs Shapley-style attribution" subtitle="Contribution share (%) by channel">
          <div className="overflow-x-auto">
            <div className="h-[300px] w-full min-w-[480px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 16, left: 0, bottom: 4 }}>
                  <CartesianGrid vertical={false} stroke={AXIS_STROKE} strokeDasharray="3 3" />
                  <XAxis
                    dataKey="channel"
                    stroke={AXIS_STROKE}
                    tick={TICK}
                    tickLine={false}
                    axisLine={{ stroke: AXIS_STROKE }}
                    interval={0}
                    angle={-20}
                    textAnchor="end"
                    height={60}
                  />
                  <YAxis
                    stroke={AXIS_STROKE}
                    tick={TICK}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(v: number) => `${Number(v).toFixed(0)}%`}
                    width={44}
                  />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    cursor={{ fill: 'rgba(255,255,255,0.04)' }}
                    labelStyle={{ color: '#eaf1f8' }}
                    formatter={((v: any, name: any) => [
                      formatPct(Number(v), 2),
                      name === 'markov' ? 'Markov' : 'Shapley',
                    ]) as any}
                    animationDuration={600}
                  />
                  <Legend wrapperStyle={{ fontSize: 12, color: '#5f7186' }} />
                  <Bar dataKey="markov" name="Markov" fill="#22d3ee" radius={[3, 3, 0, 0]} maxBarSize={28} animationDuration={600} />
                  <Bar dataKey="shapley" name="Shapley" fill="#a3e635" radius={[3, 3, 0, 0]} maxBarSize={28} animationDuration={600} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </Card>
      </div>

      {/* Channel filter */}
      <div className="mt-6 rounded-lg border border-line bg-surface p-4">
        <div className="mb-3 flex items-center justify-between gap-4">
          <span className="text-[11px] uppercase tracking-widest text-muted">
            Channel filter
          </span>
          <button
            type="button"
            onClick={selectAll}
            className="text-xs text-accent transition-colors hover:text-accent/80"
          >
            Select all
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          {allChannels.map((channel) => {
            const on = !selected || selected.includes(channel);
            return (
              <button
                key={channel}
                type="button"
                onClick={() => toggle(channel)}
                aria-pressed={on}
                className={clsx(
                  'rounded-full border px-3 py-1 text-xs transition-colors',
                  on
                    ? 'border-accent bg-accent/10 text-accent'
                    : 'border-line text-dim hover:border-dim/60'
                )}
              >
                {channel}
              </button>
            );
          })}
        </div>
      </div>

      {/* Ranking table + explanations */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card
          title="Channel ranking & percentage-point differences"
          subtitle="Sorted by |diff_pp| — biggest disagreement first"
        >
          <div className="overflow-x-auto">
            <table className="w-full min-w-max text-sm">
              <thead>
                <tr className="border-b border-line text-left text-[11px] uppercase tracking-widest text-dim">
                  <th className="pb-2 pr-3 font-medium">Channel</th>
                  <th className="pb-2 px-3 text-right font-medium">Markov</th>
                  <th className="pb-2 px-3 text-right font-medium">Shapley</th>
                  <th className="pb-2 pl-3 text-right font-medium">Diff (pp)</th>
                </tr>
              </thead>
              <tbody>
                {active.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-sm text-dim">
                      No channels selected.
                    </td>
                  </tr>
                ) : (
                  active.map((r) => (
                    <tr
                      key={r.channel}
                      className="border-b border-line/60 transition-colors last:border-0 hover:bg-white/5"
                    >
                      <td className="py-2.5 pr-3 text-foreground">{r.channel}</td>
                      <td className="px-3 py-2.5 text-right font-mono text-accent">
                        {formatPct(r.markov_pct, 2)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-acid">
                        {formatPct(r.shapley_pct, 2)}
                      </td>
                      <td
                        className={clsx(
                          'py-2.5 pl-3 text-right font-mono',
                          r.diff_pp >= 0 ? 'text-accent' : 'text-[#f59e0b]'
                        )}
                      >
                        {r.diff_pp >= 0 ? '+' : ''}
                        {r.diff_pp.toFixed(2)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>

        <div className="flex flex-col gap-6">
          {/* Largest disagreement callout */}
          <Card title="Largest disagreement">
            <div className="rounded-lg border border-line bg-elevated/40 p-5">
              <div className="text-[11px] uppercase tracking-widest text-muted">Channel</div>
              <div className="mt-1.5 font-mono text-2xl text-foreground">{largestChannel}</div>
              <div className="mt-3 font-mono text-3xl text-[#f59e0b]">
                {largestDiff >= 0 ? '+' : ''}
                {largestDiff.toFixed(2)} pp
              </div>
              <p className="mt-2 text-xs text-dim">
                Absolute gap between Markov removal-effect share and Shapley-style credit share.
              </p>
            </div>
          </Card>

          {/* Explanations */}
          <Card title="Generated explanations" subtitle={`${explanations.length} notes`}>
            {explanations.length === 0 ? (
              <p className="py-3 text-sm text-dim">No explanations available.</p>
            ) : (
              <ul className="space-y-3">
                {explanations.map((text, i) => (
                  <li
                    key={i}
                    className="flex gap-3 rounded-lg border border-line/60 bg-elevated/40 p-3.5"
                  >
                    <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md bg-accent/10">
                      {i % 2 === 0 ? (
                        <Quote className="size-3.5 text-accent" />
                      ) : (
                        <MessageSquare className="size-3.5 text-accent" />
                      )}
                    </span>
                    <p className="min-w-0 flex-1 text-sm text-muted">{text}</p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>

      {/* Individual contribution inspection */}
      <div className="mt-6">
        <Card
          title="Individual contribution inspection"
          subtitle="Look up one channel across both models"
          actions={
            <select
              value={inspected?.channel ?? ''}
              onChange={(e) => setInspectChannel(e.target.value)}
              className="rounded-md border border-line bg-elevated px-3 py-1.5 text-sm text-foreground outline-none transition-colors focus:border-accent"
            >
              {rows.map((r) => (
                <option key={r.channel} value={r.channel}>
                  {r.channel}
                </option>
              ))}
            </select>
          }
        >
          {inspected ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              <div className="rounded-lg border border-line bg-elevated/40 p-4">
                <div className="text-[11px] uppercase tracking-widest text-muted">
                  Markov share
                </div>
                <div className="mt-2 font-mono text-2xl text-accent">
                  {formatPct(inspected.markov_pct, 2)}
                </div>
                <div className="mt-2 font-mono text-xs text-dim">
                  removal effect{' '}
                  <span className="text-foreground">
                    {inspectedMarkov ? inspectedMarkov.removal_effect.toFixed(4) : '—'}
                  </span>
                </div>
              </div>
              <div className="rounded-lg border border-line bg-elevated/40 p-4">
                <div className="text-[11px] uppercase tracking-widest text-muted">
                  Shapley share
                </div>
                <div className="mt-2 font-mono text-2xl text-acid">
                  {formatPct(inspected.shapley_pct, 2)}
                </div>
                <div className="mt-2 font-mono text-xs text-dim">
                  credit <span className="text-foreground">
                    {inspectedShapley ? formatNumber(inspectedShapley.credit) : '—'}
                  </span>
                </div>
              </div>
              <div className="rounded-lg border border-line bg-elevated/40 p-4 sm:col-span-2 xl:col-span-1">
                <div className="text-[11px] uppercase tracking-widest text-muted">
                  Difference
                </div>
                <div
                  className={clsx(
                    'mt-2 font-mono text-2xl',
                    inspected.diff_pp >= 0 ? 'text-accent' : 'text-[#f59e0b]'
                  )}
                >
                  {inspected.diff_pp >= 0 ? '+' : ''}
                  {inspected.diff_pp.toFixed(2)} pp
                </div>
                <div className="mt-2 text-xs text-dim">
                  {inspected.diff_pp >= 0
                    ? 'Markov attributes more share than Shapley-style credit.'
                    : 'Shapley-style credit attributes more share than Markov.'}
                </div>
              </div>
            </div>
          ) : (
            <p className="py-4 text-sm text-dim">No channels available.</p>
          )}
        </Card>
      </div>
    </div>
  );
}
