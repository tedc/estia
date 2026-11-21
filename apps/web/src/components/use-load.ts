'use client';

import { type DependencyList, useCallback, useEffect, useRef, useState } from 'react';
import { messageOf, statusOf } from '@/lib/api';

export interface Loaded<T> {
  data: T | null;
  error: string | null;
  /** The HTTP status of the error: a 403 or 404 gets no «Riprova» (`ErrorNote`). */
  status: number | null;
  loading: boolean;
  /** Loads again, keeping the current data on screen meanwhile. */
  reload: () => Promise<void>;
}

/** Loads data for a page; a newer load always wins over an older one still in flight. */
export function useLoad<T>(load: () => Promise<T>, deps: DependencyList): Loaded<T> {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const generation = useRef(0);
  const run = useCallback(
    async () => {
      const mine = ++generation.current;
      setLoading(true);
      try {
        const result = await load();
        if (mine !== generation.current) return;
        setData(result);
        setError(null);
        setStatus(null);
      } catch (e) {
        if (mine !== generation.current) return;
        setError(messageOf(e));
        setStatus(statusOf(e));
      } finally {
        if (mine === generation.current) setLoading(false);
      }
    },
    // biome-ignore lint/correctness/useExhaustiveDependencies: the caller lists the dependencies.
    deps,
  );
  useEffect(() => {
    void run();
  }, [run]);
  return { data, error, status, loading, reload: run };
}
