'use client';

import { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { getAnalytics, getHealth, type Analytics, type Health } from './api';

/**
 * Shared store so every consumer (AppShell, Sidebar, pages) reads the same
 * health + analytics snapshot with a single network fetch.
 */
let analytics: Analytics | null = null;
let health: Health | null = null;
let error: string | null = null;
let loading = true;
let inflight: Promise<void> | null = null;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((listener) => listener());
}

function extractErrorMessage(err: unknown): string {
  if (axios.isAxiosError(err)) return err.message;
  if (err instanceof Error) return err.message;
  return 'Request failed';
}

function load(): Promise<void> {
  if (inflight) return inflight;
  loading = true;
  error = null;
  emit();
  inflight = (async () => {
    try {
      const [h, a] = await Promise.all([getHealth(), getAnalytics()]);
      health = h;
      analytics = a;
      error = null;
    } catch (err) {
      error = extractErrorMessage(err);
      // previous analytics/health are intentionally preserved
    } finally {
      loading = false;
      inflight = null;
      emit();
    }
  })();
  return inflight;
}

export interface UseAnalyticsResult {
  analytics: Analytics | null;
  health: Health | null;
  error: string | null;
  loading: boolean;
  refresh: () => void;
}

export function useAnalytics(): UseAnalyticsResult {
  const [, setTick] = useState(0);

  useEffect(() => {
    const listener = () => setTick((t) => t + 1);
    listeners.add(listener);
    void load();
    return () => {
      listeners.delete(listener);
    };
  }, []);

  const refresh = useCallback(() => {
    void load();
  }, []);

  return { analytics, health, error, loading, refresh };
}
