'use client';

import { useRef, useState } from 'react';
import { clsx } from 'clsx';
import { ArrowDownToLine, CheckCircle2, RefreshCw, Upload } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { KpiCard } from '@/components/ui/KpiCard';
import { PageHeader } from '@/components/ui/PageHeader';
import { Skeleton } from '@/components/ui/Skeleton';
import { useAnalytics } from '@/lib/useAnalytics';
import { exportCleanedUrl, postRecalculate, postUpload } from '@/lib/api';
import { formatNumber } from '@/lib/format';

const DESCRIPTION =
  'Inspect the cleaning pipeline end-to-end — from raw upload through validation, previews and export.';

/* -------------------------------- Skeletons -------------------------------- */

function LoadingBlock() {
  return (
    <div className="animate-fade-up">
      <PageHeader title="Data Management" description={DESCRIPTION} />
      <Skeleton className="h-36" />
      <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-24" />
        ))}
      </div>
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Skeleton className="h-72" />
        <Skeleton className="h-72" />
      </div>
      <Skeleton className="mt-6 h-80" />
    </div>
  );
}

function ErrorBlock({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="animate-fade-up">
      <PageHeader title="Data Management" description={DESCRIPTION} />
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

/* -------------------------------- Helpers --------------------------------- */

function qualityClass(score: number): string {
  if (score >= 95) return 'text-acid';
  if (score >= 80) return 'text-accent';
  return 'text-[#f59e0b]';
}

function formatValue(value: unknown): string {
  if (value === null || value === undefined) return '—';
  if (typeof value === 'number') return formatNumber(value);
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'string') return value;
  return String(value);
}

interface PreviewTableProps {
  rows: Record<string, unknown>[];
}

function PreviewTable({ rows }: PreviewTableProps) {
  if (rows.length === 0) {
    return <p className="py-6 text-center text-sm text-dim">No preview rows available.</p>;
  }
  const columns = Object.keys(rows[0]);
  return (
    <div className="max-h-80 overflow-auto rounded-md border border-line">
      <table className="w-full min-w-max text-left font-mono text-xs">
        <thead className="sticky top-0 z-10 bg-elevated">
          <tr className="border-b border-line text-[10px] uppercase tracking-widest text-muted">
            {columns.map((col) => (
              <th key={col} className="whitespace-nowrap px-3 py-2 font-medium">
                {col}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className="border-b border-line/50 transition-colors hover:bg-white/5">
              {columns.map((col) => (
                <td key={col} className="whitespace-nowrap px-3 py-1.5 text-foreground/90">
                  {formatValue(row[col])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ---------------------------------- Page ---------------------------------- */

export default function DataPage() {
  const { analytics, loading, error, refresh } = useAnalytics();
  const [previewTab, setPreviewTab] = useState<'original' | 'cleaned'>('original');
  const [uploading, setUploading] = useState(false);
  const [uploadNote, setUploadNote] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [recalculating, setRecalculating] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    setUploadNote(null);
    try {
      await postUpload(file);
      setUploadNote({ kind: 'ok', text: `Uploaded ${file.name} — analytics refreshed.` });
      refresh();
    } catch (err) {
      setUploadNote({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Upload failed.',
      });
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleRecalculate = async () => {
    setRecalculating(true);
    try {
      await postRecalculate();
      refresh();
    } catch {
      refresh();
    } finally {
      setRecalculating(false);
    }
  };

  if (error) return <ErrorBlock message={error} onRetry={refresh} />;
  if (!analytics) {
    return loading ? (
      <LoadingBlock />
    ) : (
      <ErrorBlock message="No analytics data available." onRetry={refresh} />
    );
  }

  const { dataset, cleaning } = analytics;
  const log = cleaning?.log ?? [];
  const validation = cleaning?.validation_report ?? {};
  const previews = cleaning?.previews ?? { original: [], cleaned: [] };
  const previewRows = (previewTab === 'original' ? previews.original : previews.cleaned ?? [])
    .slice(0, 8) as Record<string, unknown>[];
  const validationEntries = Object.entries(validation ?? {});

  return (
    <div className="animate-fade-up">
      <PageHeader title="Data Management" description={DESCRIPTION} />

      {/* Dataset source */}
      <Card title="Dataset source" subtitle="Current file loaded into the pipeline">
        <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
          <div className="min-w-0">
            <div className="truncate font-mono text-base text-foreground" title={dataset.filename}>
              {dataset.filename || '—'}
            </div>
            <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted">
              <span>
                Sheet <span className="font-mono text-accent">{dataset.sheet || '—'}</span>
              </span>
              <span>
                Dates{' '}
                <span className="font-mono text-foreground">
                  {dataset.date_min || '—'} → {dataset.date_max || '—'}
                </span>
              </span>
              <span>
                Channels <span className="font-mono text-foreground">{dataset.channels?.length ?? 0}</span>
              </span>
            </div>
          </div>
          <div className="shrink-0 text-left md:text-right">
            <div className="text-[11px] uppercase tracking-widest text-muted">Quality score</div>
            <div className={clsx('mt-1 font-mono text-5xl leading-none', qualityClass(dataset.quality_score))}>
              {dataset.quality_score?.toFixed?.(1) ?? formatValue(dataset.quality_score)}
            </div>
            <div className="mt-2 font-mono text-[10px] text-dim">{dataset.quality_score_formula}</div>
          </div>
        </div>
      </Card>

      {/* KPI row */}
      <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
        <KpiCard label="Original rows" value={formatNumber(dataset.original_rows)} accent="cyan" />
        <KpiCard label="Cleaned rows" value={formatNumber(dataset.cleaned_rows)} accent="acid" />
        <KpiCard label="Duplicates removed" value={formatNumber(dataset.duplicates_removed)} />
        <KpiCard label="Missing values" value={formatNumber(dataset.missing_values)} />
        <KpiCard label="Corrected values" value={formatNumber(dataset.corrected_values)} accent="blue" />
        <KpiCard
          label="Validation issues"
          value={formatNumber(dataset.validation_issues)}
          accent={dataset.validation_issues > 0 ? 'dim' : 'acid'}
        />
      </div>

      {/* Cleaning history + validation report */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card title="Cleaning history" subtitle={`${log.length} pipeline steps`}>
          {log.length === 0 ? (
            <p className="py-4 text-sm text-dim">No cleaning steps recorded.</p>
          ) : (
            <ol className="space-y-4">
              {log.map((entry, i) => (
                <li key={i} className="flex gap-3">
                  <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border border-line bg-elevated font-mono text-[10px] text-accent">
                    {i + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-xs uppercase tracking-wide text-accent">
                        {entry.step}
                      </span>
                      <span className="shrink-0 rounded-full bg-accent/10 px-2 py-0.5 font-mono text-[10px] text-accent">
                        {formatNumber(entry.affected)} affected
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-muted">{entry.detail}</p>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </Card>

        <Card title="Validation report" subtitle="Automated checks after cleaning">
          {validationEntries.length === 0 ? (
            <p className="py-4 text-sm text-dim">No validation report available.</p>
          ) : (
            <div className="space-y-0">
              {validationEntries.map(([key, value]) => (
                <div
                  key={key}
                  className="flex items-baseline justify-between gap-4 border-b border-line/60 py-2.5 last:border-0"
                >
                  <span className="truncate text-sm text-muted" title={key}>
                    {key.replace(/_/g, ' ')}
                  </span>
                  <span className="shrink-0 font-mono text-sm text-foreground">
                    {formatValue(value)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Dataset previews */}
      <div className="mt-6">
        <Card
          title="Dataset previews"
          subtitle="First 8 rows of each stage"
          actions={
            <div className="flex rounded-md border border-line p-0.5">
              {(['original', 'cleaned'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setPreviewTab(tab)}
                  className={clsx(
                    'rounded px-3 py-1 text-xs capitalize transition-colors',
                    previewTab === tab
                      ? 'bg-accent text-background'
                      : 'text-muted hover:text-foreground'
                  )}
                >
                  {tab}
                </button>
              ))}
            </div>
          }
        >
          <div className="overflow-x-auto">
            <PreviewTable rows={previewRows} />
          </div>
        </Card>
      </div>

      {/* Actions */}
      <div className="mt-6 rounded-lg border border-line bg-surface p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <a
              href={exportCleanedUrl()}
              download
              className="flex items-center gap-2 rounded-md bg-accent px-4 py-2 text-sm font-medium text-background transition-colors hover:bg-accent/90"
            >
              <ArrowDownToLine className="size-4" />
              Download cleaned CSV
            </a>

            <input
              ref={fileRef}
              type="file"
              accept=".xlsx,.csv"
              className="hidden"
              onChange={(e) => void handleUpload(e.target.files?.[0])}
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileRef.current?.click()}
              className="flex items-center gap-2 rounded-md border border-line px-4 py-2 text-sm text-foreground transition-colors hover:border-dim/60 disabled:opacity-60"
            >
              <Upload className="size-4" />
              {uploading ? 'Uploading…' : 'Upload replacement'}
            </button>

            <button
              type="button"
              disabled={recalculating}
              onClick={() => void handleRecalculate()}
              className="flex items-center gap-2 rounded-md border border-line px-4 py-2 text-sm text-foreground transition-colors hover:border-dim/60 disabled:opacity-60"
            >
              <RefreshCw className={clsx('size-4', recalculating && 'animate-spin')} />
              {recalculating ? 'Recalculating…' : 'Recalculate analytics'}
            </button>
          </div>

          <div className="flex flex-col items-start gap-1 lg:items-end">
            <p className="text-xs text-dim">Processed in memory — no persistence</p>
            {uploadNote ? (
              <p
                className={clsx(
                  'flex items-center gap-1.5 text-xs',
                  uploadNote.kind === 'ok' ? 'text-acid' : 'text-[#f59e0b]'
                )}
              >
                {uploadNote.kind === 'ok' ? (
                  <CheckCircle2 className="size-3.5" />
                ) : (
                  <span className="font-mono">✕</span>
                )}
                {uploadNote.text}
              </p>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
