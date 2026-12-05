import type { Dataset } from "@/lib/types";
import { emptyDataset } from "@/lib/empty-dataset";

/**
 * First-paint skeleton. The product ships no fictional listings: the live
 * dataset is loaded from the Django backend at runtime. Server render and the
 * first client paint both use this empty dataset so hydration matches.
 */
export const seedDataset: Dataset = emptyDataset;
