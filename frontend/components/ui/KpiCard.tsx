import { clsx } from 'clsx';

export interface KpiCardProps {
  label: string;
  value: string | number;
  sublabel?: string;
  accent?: 'cyan' | 'acid' | 'blue' | 'dim' | string;
}

const accentClasses: Record<string, string> = {
  cyan: 'text-accent',
  acid: 'text-acid',
  blue: 'text-blue',
  dim: 'text-dim',
};

export function KpiCard({ label, value, sublabel, accent }: KpiCardProps) {
  return (
    <div className="rounded-lg border border-line bg-surface p-5 transition-colors duration-200 hover:border-dim/60">
      <div className="text-[11px] uppercase tracking-widest text-muted">
        {label}
      </div>
      <div
        className={clsx(
          'mt-3 font-mono text-3xl leading-none',
          accent ? (accentClasses[accent] ?? 'text-foreground') : 'text-foreground'
        )}
      >
        {value}
      </div>
      {sublabel ? (
        <div className="mt-2 truncate text-xs text-dim">{sublabel}</div>
      ) : null}
    </div>
  );
}

export default KpiCard;
