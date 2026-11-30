'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, RefreshCw, Search } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/PageHeader';
import { Skeleton } from '@/components/ui/Skeleton';
import { getData, type DataResponse } from '@/lib/api';
import { useAnalytics } from '@/lib/useAnalytics';
import { formatINR, formatNumber } from '@/lib/format';

const DESCRIPTION =
  'Search, filter and inspect individual customer journeys end to end.';

const PAGE_SIZE = 12;

interface Filters {
  search: string;
  channel: string;
  city: string;
  device: string;
  converted: string; // '' | 'true' | 'false'
  date_from: string;
  date_to: string;
}

const EMPTY_FILTERS: Filters = {
  search: '',
  channel: '',
  city: '',
  device: '',
  converted: '',
  date_from: '',
  date_to: '',
};

/* -------------------------------- Skeletons -------------------------------- */

function JourneySkeleton() {
  return (
    <div className="rounded-lg border border-line bg-surface p-5">
      <div className="flex items-center justify-between gap-4">
        <Skeleton className="h-4 w-44" />
        <Skeleton className="h-5 w-28" />
      </div>
      <Skeleton className="mt-3 h-3 w-64" />
      <div className="mt-5 flex gap-2">
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} className="h-7 w-20 rounded-full" />
        ))}
      </div>
      <Skeleton className="mt-5 h-3 w-full" />
    </div>
  );
}

function ErrorBlock({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="animate-fade-up">
      <PageHeader title="Journey Explorer" description={DESCRIPTION} />
      <div className="rounded-lg border border-line bg-surface p-8">
        <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-xl tracking-tight text-foreground">
              Failed to load journeys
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

/* ------------------------------ Journey card ------------------------------- */

function TerminalNode({ converted }: { converted: boolean }) {
  return (
    <span className="flex shrink-0 flex-col items-center">
      <span
        className={
          converted
            ? 'rounded-md border border-acid/40 bg-acid/10 px-2 py-1 font-mono text-[10px] font-semibold text-acid'
            : 'rounded-md border border-line bg-elevated px-2 py-1 font-mono text-[10px] text-muted'
        }
      >
        {converted ? 'CONVERSION' : 'NULL'}
      </span>
    </span>
  );
}

function Timeline({ sequence, converted }: { sequence: string[]; converted: boolean }) {
  const nodes = sequence.length > 0 ? sequence : ['(no channel sequence)'];

  return (
    <div className="-mx-1 overflow-x-auto pb-1">
      <div className="flex min-w-max items-center gap-1 px-1">
        {/* START */}
        <span className="flex shrink-0 flex-col items-center">
          <span className="rounded-md border border-line bg-elevated px-2 py-1 font-mono text-[10px] text-dim">
            START
          </span>
        </span>

        {nodes.map((channel, i) => {
          const isOnly = nodes.length === 1;
          const isFirst = i === 0;
          const isLast = i === nodes.length - 1;
          const tag = isOnly ? '1st/last' : isFirst ? '1st' : isLast ? 'last' : null;
          return (
            <span key={`${channel}-${i}`} className="flex shrink-0 items-center">
              <span className="h-px w-4 bg-line sm:w-6" />
              <span className="flex shrink-0 flex-col items-center gap-0.5">
                <span className="rounded-full border border-line bg-elevated px-2.5 py-1 text-xs text-foreground">
                  {channel}
                </span>
                <span className="font-mono text-[9px] uppercase tracking-wider text-dim">
                  {tag ?? `#${i + 1}`}
                </span>
              </span>
              <span className="h-px w-4 bg-line sm:w-6" />
            </span>
          );
        })}

        {/* Terminal */}
        <TerminalNode converted={converted} />
      </div>
    </div>
  );
}

function JourneyCard({ record }: { record: any }) {
  const sequence: string[] = Array.isArray(record.channel_sequence)
    ? record.channel_sequence
    : typeof record.channel_sequence === 'string' && record.channel_sequence
      ? record.channel_sequence
          .split(/→|->|,|\|/)
          .map((s: string) => s.trim())
          .filter(Boolean)
      : [];

  const converted = Boolean(record.converted);
  const touchpoints =
    typeof record.touchpoint_count === 'number'
      ? record.touchpoint_count
      : sequence.length;

  return (
    <div className="rounded-lg border border-line bg-surface p-5 transition-colors hover:border-dim/60">
      {/* Header row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-mono text-sm text-accent">{record.journey_id}</span>
        <span className="flex items-center gap-2">
          <span className="font-mono text-xs text-dim">{record.date}</span>
          {converted ? (
            <span className="rounded-full bg-acid/10 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-acid">
              Converted · {formatINR(Number(record.revenue_inr) || 0)}
            </span>
          ) : (
            <span className="rounded-full border border-line px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-muted">
              No conversion
            </span>
          )}
        </span>
      </div>

      <div className="mt-1 truncate text-xs text-muted">
        {record.city || '—'} • {record.device_type || '—'} •{' '}
        {record.product_name || '—'}
      </div>

      {/* Timeline */}
      <div className="mt-4">
        <Timeline sequence={sequence} converted={converted} />
      </div>

      {/* Footer meta */}
      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-line/60 pt-3 text-[11px] text-dim">
        <span>
          first → last:{' '}
          <span className="font-mono text-muted">
            {record.first_touch_channel || '—'} → {record.last_touch_channel || '—'}
          </span>
        </span>
        <span>
          touchpoints:{' '}
          <span className="font-mono text-muted">{formatNumber(touchpoints)}</span>
        </span>
        <span>
          session:{' '}
          <span className="font-mono text-muted">
            {formatNumber(Number(record.session_duration_sec) || 0)}s
          </span>
        </span>
        <span>
          ad spend:{' '}
          <span className="font-mono text-muted">
            {formatINR(Number(record.ad_spend_inr) || 0)}
          </span>
        </span>
        <span>
          revenue:{' '}
          <span className={converted ? 'font-mono text-acid' : 'font-mono text-muted'}>
            {formatINR(Number(record.revenue_inr) || 0)}
          </span>
        </span>
        {record.customer_id ? (
          <span>
            customer:{' '}
            <span className="font-mono text-muted">{record.customer_id}</span>
          </span>
        ) : null}
      </div>
    </div>
  );
}

/* ---------------------------------- Page ---------------------------------- */

export default function JourneysPage() {
  const { analytics, loading: analyticsLoading, error: analyticsError, refresh } = useAnalytics();

  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<DataResponse | null>(null);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [fetching, setFetching] = useState(true);
  const [devices, setDevices] = useState<string[]>(['Mobile', 'Desktop', 'Tablet']);
  const [cities, setCities] = useState<string[]>([]);
  const [reloadKey, setReloadKey] = useState(0);
  const reqId = useRef(0);

  /* Debounce search 300ms */
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(filters.search), 300);
    return () => clearTimeout(timer);
  }, [filters.search]);

  /* Derive device + city options from loaded records (accumulate unique values) */
  const absorbOptions = useCallback((records: any[]) => {
    const devSet = new Set<string>(['Mobile', 'Desktop', 'Tablet']);
    const citySet = new Set<string>();
    records.forEach((r) => {
      if (r.device_type) devSet.add(String(r.device_type));
      if (r.city) citySet.add(String(r.city));
    });
    setDevices((prev) => Array.from(new Set([...prev, ...devSet])).sort());
    setCities((prev) => {
      const merged = Array.from(new Set([...prev, ...citySet])).sort();
      return merged;
    });
  }, []);

  /* Fetch on filter/page change */
  useEffect(() => {
    const id = ++reqId.current;
    setFetching(true);
    getData({
      page,
      page_size: PAGE_SIZE,
      search: debouncedSearch || undefined,
      channel: filters.channel || undefined,
      city: filters.city || undefined,
      device: filters.device || undefined,
      converted: filters.converted || undefined,
      date_from: filters.date_from || undefined,
      date_to: filters.date_to || undefined,
    })
      .then((res) => {
        if (id !== reqId.current) return; // stale response
        setData(res);
        setFetchError(null);
        absorbOptions(res.records || []);
      })
      .catch((err: any) => {
        if (id !== reqId.current) return;
        setFetchError(err?.message || 'Request failed');
      })
      .finally(() => {
        if (id === reqId.current) setFetching(false);
      });
  }, [page, debouncedSearch, filters.channel, filters.city, filters.device, filters.converted, filters.date_from, filters.date_to, absorbOptions, reloadKey]);

  const setFilter = (key: keyof Filters, value: string) => {
    setFilters((f) => ({ ...f, [key]: value }));
    setPage(1);
  };

  const resetFilters = () => {
    setFilters(EMPTY_FILTERS);
    setDebouncedSearch('');
    setPage(1);
  };

  const channels = useMemo(
    () => analytics?.dataset.channels ?? [],
    [analytics]
  );

  const records = data?.records ?? [];
  const totalPages = data?.pages ?? 0;
  const total = data?.total ?? 0;
  const hasFilters =
    Boolean(debouncedSearch) ||
    Boolean(filters.channel) ||
    Boolean(filters.city) ||
    Boolean(filters.device) ||
    Boolean(filters.converted) ||
    Boolean(filters.date_from) ||
    Boolean(filters.date_to);

  /* Page-level analytics failure with no data */
  if (analyticsError && !analytics && !analyticsLoading) {
    return <ErrorBlock message={analyticsError} onRetry={refresh} />;
  }

  const inputClass =
    'h-9 w-full rounded-md border border-line bg-elevated px-2.5 text-sm text-foreground placeholder:text-dim focus:border-accent focus:outline-none';
  const labelClass = 'mb-1 block text-[11px] uppercase tracking-widest text-muted';

  return (
    <div className="animate-fade-up">
      <PageHeader
        title="Journey Explorer"
        description={`${DESCRIPTION} Dataset: ${analytics?.dataset.filename ?? '—'} · ${
          analytics?.dataset.date_min ?? '—'
        } → ${analytics?.dataset.date_max ?? '—'}`}
      />

      {/* Filter bar */}
      <Card className="mb-6">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
          <div className="sm:col-span-2 lg:col-span-2 xl:col-span-2">
            <label className={labelClass} htmlFor="j-search">
              Search
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-dim" />
              <input
                id="j-search"
                type="text"
                value={filters.search}
                onChange={(e) => setFilter('search', e.target.value)}
                placeholder="journey id, customer, product…"
                className={`${inputClass} pl-8`}
              />
            </div>
          </div>

          <div>
            <label className={labelClass} htmlFor="j-channel">
              Channel
            </label>
            <select
              id="j-channel"
              value={filters.channel}
              onChange={(e) => setFilter('channel', e.target.value)}
              className={inputClass}
            >
              <option value="">All channels</option>
              {channels.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className={labelClass} htmlFor="j-city">
              City
            </label>
            <select
              id="j-city"
              value={filters.city}
              onChange={(e) => setFilter('city', e.target.value)}
              className={inputClass}
            >
              <option value="">All cities</option>
              {cities.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className={labelClass} htmlFor="j-device">
              Device
            </label>
            <select
              id="j-device"
              value={filters.device}
              onChange={(e) => setFilter('device', e.target.value)}
              className={inputClass}
            >
              <option value="">All devices</option>
              {devices.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className={labelClass} htmlFor="j-converted">
              Converted
            </label>
            <select
              id="j-converted"
              value={filters.converted}
              onChange={(e) => setFilter('converted', e.target.value)}
              className={inputClass}
            >
              <option value="">All</option>
              <option value="true">Converted</option>
              <option value="false">Non-converting</option>
            </select>
          </div>

          <div>
            <label className={labelClass} htmlFor="j-from">
              From
            </label>
            <input
              id="j-from"
              type="date"
              value={filters.date_from}
              onChange={(e) => setFilter('date_from', e.target.value)}
              className={inputClass}
            />
          </div>

          <div>
            <label className={labelClass} htmlFor="j-to">
              To
            </label>
            <input
              id="j-to"
              type="date"
              value={filters.date_to}
              onChange={(e) => setFilter('date_to', e.target.value)}
              className={inputClass}
            />
          </div>

          <div className="flex items-end xl:col-span-7">
            <button
              type="button"
              onClick={resetFilters}
              disabled={!hasFilters}
              className="h-9 rounded-md border border-line px-4 text-sm text-muted transition-colors hover:border-dim hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
            >
              Reset
            </button>
            <span className="ml-4 self-center font-mono text-xs text-dim">
              {fetching && data ? 'updating…' : `${formatNumber(total)} journeys`}
            </span>
          </div>
        </div>
      </Card>

      {/* Fetch error (with previous data possibly still on screen) */}
      {fetchError ? (
        <div className="mb-6 rounded-lg border border-line bg-surface p-6">
          <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-lg text-foreground">
                Could not load journeys
              </h2>
              <p className="mt-1 font-mono text-sm text-muted">{fetchError}</p>
            </div>
            <button
              type="button"
              onClick={() => setReloadKey((k) => k + 1)}
              className="flex items-center gap-2 rounded-md bg-accent px-4 py-2 text-sm font-medium text-background transition-colors hover:bg-accent/90"
            >
              <RefreshCw className="size-4" />
              Retry
            </button>
          </div>
        </div>
      ) : null}

      {/* Results */}
      {!data && fetching ? (
        <div className="space-y-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <JourneySkeleton key={i} />
          ))}
        </div>
      ) : records.length === 0 && !fetching ? (
        <div className="rounded-lg border border-line bg-surface p-10 text-center">
          <p className="font-display text-lg text-foreground">No journeys match</p>
          <p className="mt-2 text-sm text-muted">
            Try clearing filters or widening the date range.
          </p>
          {hasFilters ? (
            <button
              type="button"
              onClick={resetFilters}
              className="mt-4 rounded-md border border-line px-4 py-2 text-sm text-muted hover:border-dim hover:text-foreground"
            >
              Reset filters
            </button>
          ) : null}
        </div>
      ) : (
        <div
          className={`space-y-4 transition-opacity ${fetching ? 'opacity-60' : 'opacity-100'}`}
        >
          {records.map((record: any) => (
            <JourneyCard key={record.journey_id ?? JSON.stringify(record)} record={record} />
          ))}
        </div>
      )}

      {/* Pagination */}
      {data && totalPages > 0 ? (
        <div className="mt-6 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1 || fetching}
            className="flex items-center gap-1.5 rounded-md border border-line px-3 py-2 text-sm text-muted transition-colors hover:border-dim hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ChevronLeft className="size-4" />
            Prev
          </button>
          <span className="font-mono text-xs text-dim">
            Page {page} of {totalPages}
            <span className="mx-2 text-line">|</span>
            {formatNumber(total)} journeys
          </span>
          <button
            type="button"
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page >= totalPages || fetching}
            className="flex items-center gap-1.5 rounded-md border border-line px-3 py-2 text-sm text-muted transition-colors hover:border-dim hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
          >
            Next
            <ChevronRight className="size-4" />
          </button>
        </div>
      ) : null}
    </div>
  );
}
