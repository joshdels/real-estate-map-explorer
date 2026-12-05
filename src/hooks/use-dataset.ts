"use client";

import { useCallback, useEffect, useState } from "react";
import { createRepository } from "@/lib/repositories/factory";
import { seedDataset } from "@/lib/seed";
import { PropertyStore } from "@/lib/store";
import type { Dataset } from "@/lib/types";

let shared: Promise<PropertyStore> | undefined;

/** One PropertyStore per page load, shared by every React surface. */
export function getStore(): Promise<PropertyStore> {
  shared ??= (async () => {
    const { repository } = await createRepository();
    const store = new PropertyStore(repository);
    await store.initialize();
    return store;
  })();
  shared.catch(() => {
    shared = undefined;
  });
  return shared;
}

/** Drops the shared store so the next `getStore()` reconnects to the backend. */
export function resetStore(): void {
  shared = undefined;
}

export type DatasetStatus = "loading" | "ready" | "not-connected";

export interface DatasetState {
  /** Empty skeleton during server render and first paint, then the live data. */
  data: Dataset;
  /** The connection lifecycle: loading, ready, or not-connected. */
  status: DatasetStatus;
  /** True once the store has loaded; mutations are unavailable before then. */
  ready: boolean;
  /** True when the backend could not be reached. */
  failed: boolean;
  /** A short, user-facing reason when `status` is "not-connected". */
  error?: string;
  /** Runs a store mutation, then refreshes `data`. Rejects if the save fails. */
  mutate: (action: (store: PropertyStore) => Promise<unknown>) => Promise<void>;
  /** Re-attempts the backend connection after a failure. */
  retry: () => void;
}

export function useDataset(): DatasetState {
  const [data, setData] = useState<Dataset>(seedDataset);
  const [status, setStatus] = useState<DatasetStatus>("loading");
  const [error, setError] = useState<string | undefined>(undefined);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    getStore().then(
      (store) => {
        if (!active) return;
        setData(store.snapshot());
        setStatus("ready");
      },
      (loadError: unknown) => {
        if (!active) return;
        setStatus("not-connected");
        setError(
          loadError instanceof Error
            ? loadError.message
            : "Could not reach the listing service.",
        );
      },
    );
    return () => {
      active = false;
    };
  }, [attempt]);

  const mutate = useCallback<DatasetState["mutate"]>(async (action) => {
    const store = await getStore();
    await action(store);
    setData(store.snapshot());
  }, []);

  const retry = useCallback(() => {
    resetStore();
    setStatus("loading");
    setError(undefined);
    setAttempt((count) => count + 1);
  }, []);

  return {
    data,
    status,
    ready: status === "ready",
    failed: status === "not-connected",
    error,
    mutate,
    retry,
  };
}
