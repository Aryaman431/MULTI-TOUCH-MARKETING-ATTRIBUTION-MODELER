import type { ReactNode } from 'react';
import { clsx } from 'clsx';

export interface CardProps {
  title?: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function Card({
  title,
  subtitle,
  actions,
  children,
  className,
}: CardProps) {
  const hasHeader = Boolean(title || subtitle || actions);

  return (
    <section className={clsx('rounded-lg border border-line bg-surface p-5', className)}>
      {hasHeader ? (
        <header className="mb-4 flex items-baseline justify-between gap-4">
          <div className="min-w-0">
            {title ? (
              <h3 className="font-display text-sm uppercase tracking-wide text-muted">
                {title}
              </h3>
            ) : null}
            {subtitle ? (
              <p className="mt-1 truncate text-xs text-dim">{subtitle}</p>
            ) : null}
          </div>
          {actions ? <div className="shrink-0">{actions}</div> : null}
        </header>
      ) : null}
      {children}
    </section>
  );
}

export default Card;
