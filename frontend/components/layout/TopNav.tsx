'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { clsx } from 'clsx';
import { Menu, RefreshCw } from 'lucide-react';
import { postRecalculate } from '@/lib/api';
import { useAnalytics } from '@/lib/useAnalytics';

const segmentLabels: Record<string, string> = {
  data: 'Data Management',
  attribution: 'Attribution Models',
  comparison: 'Model Comparison',
  roas: 'ROAS Analytics',
  funnel: 'Conversion Funnel',
  journeys: 'Journey Explorer',
  insights: 'Business Insights',
};

export interface TopNavProps {
  open: boolean;
  onToggle: () => void;
  refresh: () => void;
}

function formatTimestamp(value: string | null | undefined): string {
  if (!value) return '—';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function TopNav({ open, onToggle, refresh }: TopNavProps) {
  const pathname = usePathname();
  const { health } = useAnalytics();
  const [pending, setPending] = useState(false);

  const segments = pathname.split('/').filter(Boolean);
  const currentLabel =
    segments.length === 0
      ? 'Overview'
      : segmentLabels[segments[segments.length - 1]] ||
        segments[segments.length - 1];
  const parents = segments.slice(0, -1).map((segment, index) => ({
    label: segmentLabels[segment] || segment,
    href: `/${segments.slice(0, index + 1).join('/')}`,
  }));

  const handleRefresh = async () => {
    if (pending) return;
    setPending(true);
    try {
      await postRecalculate();
      refresh();
    } catch {
      /* refresh callback still lets consumers retry their own fetch */
    } finally {
      setPending(false);
    }
  };

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-background/80 backdrop-blur">
      <div className="flex items-center gap-4 px-6 py-3.5 lg:px-10">
        <button
          type="button"
          onClick={onToggle}
          aria-label="Toggle navigation"
          aria-expanded={open}
          className="shrink-0 text-muted transition-colors hover:text-foreground lg:hidden"
        >
          <Menu className="size-5" />
        </button>

        {/* Breadcrumbs */}
        <nav aria-label="Breadcrumb" className="min-w-0 flex-1 overflow-hidden">
          <ol className="flex items-center gap-1.5 truncate text-xs text-dim">
            {segments.length === 0 ? (
              <li aria-current="page" className="text-muted">
                Overview
              </li>
            ) : (
              <>
                <li className="shrink-0">
                  <Link href="/" className="transition-colors hover:text-foreground">
                    Overview
                  </Link>
                </li>
                {parents.map((parent) => (
                  <li key={parent.href} className="shrink-0">
                    <span className="px-1 text-dim">/</span>
                    <Link
                      href={parent.href}
                      className="transition-colors hover:text-foreground"
                    >
                      {parent.label}
                    </Link>
                  </li>
                ))}
                <li className="min-w-0">
                  <span className="px-1 text-dim">/</span>
                  <span aria-current="page" className="text-muted">
                    {currentLabel}
                  </span>
                </li>
              </>
            )}
          </ol>
        </nav>

        {/* Right cluster */}
        <div className="flex shrink-0 items-center gap-3 sm:gap-4">
          <span className="hidden max-w-[180px] truncate font-display text-sm font-semibold text-foreground md:block">
            {currentLabel}
          </span>

          <span className="flex items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-1 text-[11px] text-muted">
            <span
              className={clsx(
                'size-1.5 rounded-full',
                health?.dataset_loaded ? 'bg-accent' : 'bg-dim'
              )}
            />
            {health?.dataset_loaded ? 'Dataset active' : 'No dataset'}
          </span>

          <span
            className="hidden max-w-[140px] truncate font-mono text-xs text-dim lg:block"
            title={health?.last_processed ?? undefined}
          >
            {formatTimestamp(health?.last_processed)}
          </span>

          <button
            type="button"
            onClick={handleRefresh}
            disabled={pending}
            aria-label="Recalculate analytics"
            className={clsx(
              'flex size-8 items-center justify-center rounded-md border border-line bg-surface text-muted transition-colors hover:border-dim hover:text-foreground',
              pending && 'opacity-60'
            )}
          >
            <RefreshCw className={clsx('size-3.5', pending && 'animate-spin')} />
          </button>
        </div>
      </div>
    </header>
  );
}
