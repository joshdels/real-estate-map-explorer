import type { DataRepository, Dataset } from "@/lib/types";
import { emptyDataset } from "@/lib/empty-dataset";
import { validateDataset } from "@/lib/validation";

// Bump the version whenever the dataset shape changes so stale overrides are ignored.
export const STORAGE_KEY = "real-estate-map-explorer.data.v12";

/**
 * Browser-local escape hatch for development only (see `isLocalEscapeHatch`).
 * It ships no fictional data: it starts empty and only holds what the current
 * browser has saved. It is never used as a silent fallback for the backend.
 */
export class LocalRepository implements DataRepository {
  readonly source = "local" as const;

  async load(): Promise<Dataset> {
    const saved = typeof localStorage !== "undefined" ? localStorage.getItem(STORAGE_KEY) : null;
    if (!saved) return emptyDataset;
    try {
      return validateDataset(JSON.parse(saved));
    } catch (error) {
      console.warn("Saved local data was invalid; starting from an empty dataset.", error);
      return emptyDataset;
    }
  }

  async save(data: Dataset): Promise<void> {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(validateDataset(data)));
  }
}
