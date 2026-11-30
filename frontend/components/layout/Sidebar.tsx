'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { clsx } from 'clsx';
import {
  LayoutDashboard,
  Database,
  Network,
  BarChart3,
  CircleDollarSign,
  Filter,
  Route,
  Lightbulb,
  X,
} from 'lucide-react';
import { getHealth, type Health } from '@/lib/api';

const navItems = [
  { href: '/', label: 'Overview', icon: LayoutDashboard },
  { href: '/data', label: 'Data Management', icon: Database },
  { href: '/attribution', label: 'Attribution Models', icon: Network },
  { href: '/comparison', label: 'Model Comparison', icon: BarChart3 },
  { href: '/roas', label: 'ROAS Analytics', icon: CircleDollarSign },
  { href: '/funnel', label: 'Conversion Funnel', icon: Filter },
  { href: '/journeys', label: 'Journey Explorer', icon: Route },
  { href: '/insights', label: 'Business Insights', icon: Lightbulb },
];

export interface SidebarProps {
  open: boolean;
  onClose: () => void;
}

function truncateFilename(name: string): string {
  if (name.length <= 20) return name;
  const dot = name.lastIndexOf('.');
  const ext = dot > -1 ? name.slice(dot) : '';
  return `${name.slice(0, 16)}…${ext}`;
}

export default function Sidebar({ open, onClose }: SidebarProps) {
  const pathname = usePathname();
  const [health, setHealth] = useState<Health | null>(null);

  useEffect(() => {
    let cancelled = false;
    getHealth()
      .then((h) => {
        if (!cancelled) setHealth(h);
      })
      .catch(() => {
        /* backend offline — dots stay dim */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <>
      {open ? (
        <div
          aria-hidden
          onClick={onClose}
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-[2px] lg:hidden"
        />
      ) : null}

      <aside
        className={clsx(
          'fixed inset-y-0 left-0 z-50 flex w-[264px] flex-col border-r border-line bg-surface',
          'transition-transform duration-300 ease-out',
          'lg:static lg:z-auto lg:translate-x-0',
          open ? 'translate-x-0' : 'translate-x-[-100%]'
        )}
      >
        {/* Brand */}
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-5">
          <div className="flex items-center gap-3">
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden
              className="shrink-0"
            >
              <path
                d="M12 2 L22 12 L12 22 L2 12 Z"
                stroke="#22d3ee"
                strokeWidth="1.75"
              />
              <path d="M12 7.5 L16.5 12 L12 16.5 L7.5 12 Z" fill="#22d3ee" />
            </svg>
            <div className="leading-none">
              <div className="font-display text-[15px] font-semibold tracking-tight text-foreground">
                Attribution IQ
              </div>
              <div className="mt-1.5 text-[9px] uppercase tracking-[0.2em] text-dim">
                marketing intelligence
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation"
            className="text-dim transition-colors hover:text-foreground lg:hidden"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Nav */}
        <nav className="min-h-0 flex-1 overflow-y-auto px-3 py-4">
          <ul className="space-y-1">
            {navItems.map((item) => {
              const active =
                item.href === '/'
                  ? pathname === '/'
                  : pathname === item.href ||
                    pathname.startsWith(`${item.href}/`);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onClose}
                    aria-current={active ? 'page' : undefined}
                    className={clsx(
                      'relative flex items-center gap-3 rounded-md px-3 py-2.5 text-sm transition-colors duration-150',
                      active
                        ? 'bg-accent/10 text-foreground'
                        : 'text-muted hover:bg-white/5 hover:text-foreground'
                    )}
                  >
                    {active ? (
                      <span className="absolute left-0 top-1/2 h-5 w-[2px] -translate-y-1/2 rounded-full bg-accent" />
                    ) : null}
                    <item.icon className="size-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        {/* Status footer */}
        <div className="space-y-2 border-t border-line px-5 py-4 text-xs text-dim">
          <div className="flex items-center justify-between gap-2">
            <span>Dataset</span>
            <span className="flex items-center gap-1.5">
              <span
                className={clsx(
                  'size-1.5 rounded-full',
                  health?.dataset_loaded ? 'bg-accent' : 'bg-dim'
                )}
              />
              {health?.dataset_loaded ? 'Loaded' : 'Idle'}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span>Backend</span>
            <span className="flex items-center gap-1.5">
              <span
                className={clsx(
                  'size-1.5 rounded-full',
                  health && health.status === 'ok' ? 'bg-accent' : 'bg-dim'
                )}
              />
              {health
                ? health.status === 'ok'
                  ? 'Connected'
                  : health.status
                : 'Checking…'}
            </span>
          </div>
          <div
            className="truncate font-mono text-[11px]"
            title={health?.dataset_filename}
          >
            {health?.dataset_filename
              ? truncateFilename(health.dataset_filename)
              : '—'}
          </div>
        </div>
      </aside>
    </>
  );
}
