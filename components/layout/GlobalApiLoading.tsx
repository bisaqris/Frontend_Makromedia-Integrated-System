'use client';

import { useSyncExternalStore } from 'react';
import { getApiLoadingSnapshot, subscribeApiLoading } from '@/lib/apiLoading';

export default function GlobalApiLoading() {
  const pendingCount = useSyncExternalStore(
    subscribeApiLoading,
    getApiLoadingSnapshot,
    () => 0
  );

  if (pendingCount === 0) return null;

  return (
    <div
      role="progressbar"
      aria-label="Memuat data"
      aria-valuetext="Memuat data"
      className="pointer-events-none fixed inset-x-0 top-0 z-[100] h-0.5 overflow-hidden bg-primary/15"
    >
      <div className="h-full w-full animate-pulse bg-primary" />
    </div>
  );
}
