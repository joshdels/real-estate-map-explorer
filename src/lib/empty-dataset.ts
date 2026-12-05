import type { Dataset } from "@/lib/types";

/**
 * A valid, empty dataset. Used as the first-paint skeleton before the backend
 * responds, and as the starting point for the local escape-hatch repository.
 * The product ships no fictional listings: live data always comes from the
 * Django backend. The sample `data.json` is a seed fixture for the backend, not
 * runtime content.
 */
export const emptyDataset: Dataset = {
  metadata: {
    name: "Smart Property Solutions",
    version: 0,
    isSample: false,
    notice: "",
  },
  utilities: {},
  properties: [],
  destinations: [],
  routes: [],
  providers: [],
  groups: [],
  reviews: [],
};
