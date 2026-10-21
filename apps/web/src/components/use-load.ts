'use client';

import { type DependencyList, useCallback, useEffect, useRef, useState } from 'react';
import { messageOf } from '@/lib/api';

export interface Loaded<T> {
  data: T | null;
  error: string | null;
  loading: boolean;
  /** Loads again, keeping the current data on screen meanwhile. */
  reload: () => Promise<void>;
}

/** Loads data for a page; a newer load always wins over an older one still in flight. */
export function useLoad<T>(load: () => Promise<T>, deps: DependencyList): Loaded<T> {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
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
      } catch (e) {
        if (mine !== generation.current) return;
        setError(messageOf(e));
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
  return { data, error, loading, reload: run };
}
