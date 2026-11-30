'use client';

import { useMemo, useState } from 'react';
import { clsx } from 'clsx';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, RefreshCw } from 'lucide-react';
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
  'Two attribution lenses on the same journeys — Markov chain removal effects and an equal-split Shapley-style credit.';

type Tab = 'markov' | 'shapley';

/* -------------------------------- Skeletons -------------------------------- */

function LoadingBlock() {
  return (
    <div className="animate-fade-up">
      <PageHeader title="Attribution Models" description={DESCRIPTION} />
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-24" />
        ))}
      </div>
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Skeleton className="h-80" />
        <Skeleton className="h-80" />
      </div>
    </div>
  );
}

function ErrorBlock({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="animate-fade-up">
      <PageHeader title="Attribution Models" description={DESCRIPTION} />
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

/* -------------------------------- Tab bar ---------------------------------- */

function TabSwitcher({ tab, onChange }: { tab: Tab; onChange: (t: Tab) => void }) {
  const tabs: { id: Tab; label: string }[] = [
    { id: 'markov', label: 'Markov Chain' },
    { id: 'shapley', label: 'Shapley-Style' },
  ];
  return (
    <div className="mb-6 inline-flex rounded-lg border border-line bg-surface p-1">
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          onClick={() => onChange(t.id)}
          className={clsx(
            'relative rounded-md px-4 py-2 text-sm transition-colors',
            tab === t.id ? 'text-background' : 'text-muted hover:text-foreground'
          )}
        >
          {tab === t.id ? (
            <span className="absolute inset-0 rounded-md bg-accent" />
          ) : null}
          <span className="relative z-10">{t.label}</span>
        </button>
      ))}
    </div>
  );
}

/* ------------------------------ Markov tab --------------------------------- */

function MarkovTab({ analytics }: { analytics: NonNullable<ReturnType<typeof useAnalytics>['analytics']> }) {
  const markov = analytics.markov;
  const attribution = useMemo(
    () => [...(markov?.attribution ?? [])].sort((a, b) => b.attribution_pct - a.attribution_pct),
    [markov]
  );
  const maxPct = Math.max(1, ...attribution.map((a) => a.attribution_pct));
  const top = attribution[0];

  const chartData = attribution.map((a) => ({ channel: a.channel, pct: a.attribution_pct }));

  const transitions = useMemo(() => {
    const raw = markov?.transitions ?? [];
    const list = Array.isArray(raw) ? [...raw] : [];
    list.sort((a: any, b: any) => (b?.count ?? 0) - (a?.count ?? 0));
    return list.slice(0, 24);
  }, [markov]);

  const states: string[] = useMemo(() => {
    const s = markov?.transition_states;
    if (Array.isArray(s)) {
      return s.map((x) => (typeof x === 'string' ? x : String((x as any)?.name ?? x)));
    }
    return [];
  }, [markov]);

  const matrix = markov?.transition_matrix;
  const matrixCell = (from: string, to: string): number | null => {
    if (!matrix) return null;
    if (Array.isArray(matrix)) {
      const ri = states.indexOf(from);
      const ci = states.indexOf(to);
      if (ri < 0 || ci < 0) return null;
      const row = matrix[ri];
      const v = Array.isArray(row) ? row[ci] : row?.[to];
      return typeof v === 'number' ? v : null;
    }
    if (typeof matrix === 'object') {
      const row = (matrix as Record<string, unknown>)[from];
      if (row && typeof row === 'object') {
        const v = (row as Record<string, unknown>)[to];
        return typeof v === 'number' ? v : null;
      }
      return null;
    }
    return null;
  };

  const note = markov?.note;

  return (
    <div>
      {/* KPI row */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
        <KpiCard
          label="Baseline conversion probability"
          value={formatPct((markov?.baseline_conversion_probability ?? 0) * 100, 2)}
          sublabel="START → CONVERSION"
          accent="cyan"
        />
        <KpiCard
          label="Channels modeled"
          value={formatNumber(attribution.length)}
          sublabel="removal-effect states"
        />
        <KpiCard
          label="Top channel"
          value={top ? top.channel : '—'}
          sublabel={top ? formatPct(top.attribution_pct, 2) : undefined}
          accent="acid"
        />
      </div>

      {/* Removal effect bar list + share chart */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card title="Channel removal effect" subtitle="Attribution share vs raw removal effect">
          {attribution.length === 0 ? (
            <p className="py-4 text-sm text-dim">No attribution data.</p>
          ) : (
            <div className="space-y-4">
              {attribution.map((a) => (
                <div key={a.channel}>
                  <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
                    <span className="truncate text-foreground" title={a.channel}>
                      {a.channel}
                    </span>
                    <span className="shrink-0 font-mono text-xs text-muted">
                      <span className="text-accent">{formatPct(a.attribution_pct, 2)}</span>
                      <span className="mx-2 text-line">|</span>
                      <span className="text-dim">{a.removal_effect.toFixed(4)}</span>
                    </span>
                  </div>
                  <div className="h-2.5 overflow-hidden rounded-full bg-elevated">
                    <div
                      className="h-full rounded-full bg-accent transition-all duration-500"
                      style={{ width: `${Math.max(2, (a.attribution_pct / maxPct) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card title="Attribution share" subtitle="Markov attribution % by channel">
          <div className="h-[300px] w-full overflow-x-auto">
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
                  formatter={((v: any) => [formatPct(Number(v), 2), 'Attribution']) as any}
                  animationDuration={600}
                />
                <Bar dataKey="pct" name="Attribution" fill="#22d3ee" radius={[4, 4, 0, 0]} maxBarSize={36} animationDuration={600} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Transition network (row list) */}
      <div className="mt-6">
        <Card
          title="Transition network"
          subtitle={`Top ${transitions.length} transitions by frequency`}
        >
          {transitions.length === 0 ? (
            <p className="py-4 text-sm text-dim">No transition data available.</p>
          ) : (
            <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
              {transitions.map((t, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between gap-3 rounded-md border border-line/60 bg-elevated/40 px-3 py-2 text-xs transition-colors hover:border-line"
                >
                  <span className="flex min-w-0 items-center gap-2 font-mono text-foreground">
                    <span className="truncate" title={String(t.from)}>
                      {String(t.from)}
                    </span>
                    <ArrowRight className="size-3.5 shrink-0 text-accent" />
                    <span className="truncate" title={String(t.to)}>
                      {String(t.to)}
                    </span>
                  </span>
                  <span className="shrink-0 font-mono text-dim">
                    {formatNumber(t.count ?? 0)}
                    <span className="mx-1.5 text-line">|</span>
                    <span className="text-accent">{(t.probability ?? 0).toFixed(3)}</span>
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Transition matrix */}
      {states.length > 0 ? (
        <div className="mt-6">
          <Card title="Transition matrix" subtitle="Probability of moving from row state to column state">
            <div className="overflow-x-auto">
              <table className="w-full min-w-max border-collapse font-mono text-[10px]">
                <thead>
                  <tr>
                    <th className="sticky left-0 z-10 bg-surface px-2 py-1.5 text-left uppercase tracking-wider text-muted">
                      from \ to
                    </th>
                    {states.map((s) => (
                      <th
                        key={s}
                        className="whitespace-nowrap px-2 py-1.5 text-center uppercase tracking-wider text-muted"
                      >
                        {s}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {states.map((from) => (
                    <tr key={from} className="border-t border-line/60">
                      <th className="sticky left-0 z-10 whitespace-nowrap bg-surface px-2 py-1.5 text-left font-medium text-accent">
                        {from}
                      </th>
                      {states.map((to) => {
                        const v = matrixCell(from, to);
                        return (
                          <td
                            key={to}
                            className={clsx(
                              'whitespace-nowrap px-2 py-1.5 text-center',
                              !v ? 'text-dim/50' : 'text-foreground/90'
                            )}
                          >
                            {v ? v.toFixed(3) : '–'}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      ) : null}

      {/* Methodology */}
      <div className="mt-6">
        <Card title="Methodology" className="border-l-2 border-l-accent">
          <ul className="space-y-2.5 text-sm text-muted">
            <li className="flex gap-2.5">
              <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-accent" />
              Journeys are modeled as a Markov chain: <span className="font-mono text-xs text-accent">START</span> →
              channel states → <span className="font-mono text-xs text-accent">CONVERSION</span> or{' '}
              <span className="font-mono text-xs text-dim">NULL</span> (drop-out).
            </li>
            <li className="flex gap-2.5">
              <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-accent" />
              The fundamental matrix of the absorbing chain gives the probability of eventual conversion from each state.
            </li>
            <li className="flex gap-2.5">
              <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-accent" />
              <span>
                Removal effect = (baseline − probability without the channel) / baseline, i.e. how much conversion
                probability collapses when a channel is removed.
              </span>
            </li>
            <li className="flex gap-2.5">
              <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-accent" />
              Removal effects are normalized so each channel&apos;s attribution percentages sum to 100%.
            </li>
            {note ? (
              <li className="flex gap-2.5 border-t border-line/60 pt-2.5">
                <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-acid" />
                <span className="text-dim">{note}</span>
              </li>
            ) : null}
          </ul>
        </Card>
      </div>
    </div>
  );
}

/* ----------------------------- Shapley tab --------------------------------- */

function ShapleyTab({ analytics }: { analytics: NonNullable<ReturnType<typeof useAnalytics>['analytics']> }) {
  const shapley = analytics.shapley;
  const attribution = useMemo(
    () => [...(shapley?.attribution ?? [])].sort((a, b) => b.attribution_pct - a.attribution_pct),
    [shapley]
  );
  const top = attribution[0];
  const chartData = attribution.map((a) => ({ channel: a.channel, credit: a.credit }));
  const note = shapley?.note;

  return (
    <div>
      {/* KPI row */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
        <KpiCard
          label="Method"
          value={shapley?.method ?? '—'}
          sublabel="credit allocation scheme"
          accent="cyan"
        />
        <KpiCard
          label="Total credit"
          value={formatNumber(shapley?.total_credit ?? 0)}
          sublabel="sum of channel credit"
          accent="acid"
        />
        <KpiCard
          label="Top channel"
          value={top ? top.channel : '—'}
          sublabel={top ? formatPct(top.attribution_pct, 2) : undefined}
          accent="acid"
        />
      </div>

      {/* Chart + ranking */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card title="Equal-split credit contribution" subtitle="Raw credit by channel">
          <div className="h-[300px] w-full overflow-x-auto">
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
                  width={52}
                />
                <Tooltip
                  contentStyle={TOOLTIP_STYLE}
                  cursor={{ fill: 'rgba(255,255,255,0.04)' }}
                  labelStyle={{ color: '#eaf1f8' }}
                  animationDuration={600}
                />
                <Bar dataKey="credit" name="Credit" fill="#a3e635" radius={[4, 4, 0, 0]} maxBarSize={36} animationDuration={600} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card title="Channel ranking" subtitle="Credit and share of total">
          {attribution.length === 0 ? (
            <p className="py-4 text-sm text-dim">No attribution data.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-max text-sm">
                <thead>
                  <tr className="border-b border-line text-left text-[11px] uppercase tracking-widest text-dim">
                    <th className="pb-2 pr-3 font-medium">#</th>
                    <th className="pb-2 font-medium">Channel</th>
                    <th className="pb-2 text-right font-medium">Credit</th>
                    <th className="pb-2 pl-4 text-right font-medium">Share</th>
                  </tr>
                </thead>
                <tbody>
                  {attribution.map((a, i) => (
                    <tr key={a.channel} className="border-b border-line/60 last:border-0">
                      <td className="py-2.5 pr-3 font-mono text-xs text-dim">{i + 1}</td>
                      <td className="py-2.5 text-foreground">
                        <div className="flex items-center gap-3">
                          <span className="truncate">{a.channel}</span>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full min-w-24 max-w-40 overflow-hidden rounded-full bg-elevated">
                          <div
                            className="h-full rounded-full bg-acid"
                            style={{ width: `${Math.max(2, a.attribution_pct)}%` }}
                          />
                        </div>
                      </td>
                      <td className="py-2.5 text-right font-mono text-muted">
                        {formatNumber(a.credit)}
                      </td>
                      <td className="py-2.5 pl-4 text-right font-mono text-acid">
                        {formatPct(a.attribution_pct, 2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      {/* Methodology */}
      <div className="mt-6">
        <Card title="Methodology" className="border-l-2 border-l-acid">
          <ul className="space-y-2.5 text-sm text-muted">
            <li className="flex gap-2.5">
              <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-acid" />
              <span className="text-[#f59e0b]">
                Equal-split Shapley-style approximation — not exact game-theoretic Shapley.
              </span>
            </li>
            <li className="flex gap-2.5">
              <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-acid" />
              Conversion credit observed on a journey is split equally across the channels present in that journey.
            </li>
            <li className="flex gap-2.5">
              <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-acid" />
              Split credits are summed across all journeys and normalized into attribution percentages.
            </li>
            {note ? (
              <li className="flex gap-2.5 border-t border-line/60 pt-2.5">
                <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-accent" />
                <span className="text-dim">{note}</span>
              </li>
            ) : null}
          </ul>
        </Card>
      </div>
    </div>
  );
}

/* ---------------------------------- Page ---------------------------------- */

export default function AttributionPage() {
  const { analytics, loading, error, refresh } = useAnalytics();
  const [tab, setTab] = useState<Tab>('markov');

  if (error) return <ErrorBlock message={error} onRetry={refresh} />;
  if (!analytics) {
    return loading ? (
      <LoadingBlock />
    ) : (
      <ErrorBlock message="No analytics data available." onRetry={refresh} />
    );
  }

  return (
    <div className="animate-fade-up">
      <PageHeader title="Attribution Models" description={DESCRIPTION} />
      <TabSwitcher tab={tab} onChange={setTab} />
      {tab === 'markov' ? (
        <MarkovTab analytics={analytics} />
      ) : (
        <ShapleyTab analytics={analytics} />
      )}
    </div>
  );
}
