import { describe, expect, it } from "vitest";
import { seedDataset } from "@/lib/seed";
import { emptyDataset } from "@/lib/empty-dataset";

describe("first-paint seed", () => {
  it("ships no fictional listings; the live dataset comes from the backend", () => {
    expect(seedDataset).toBe(emptyDataset);
    expect(seedDataset.metadata.isSample).toBe(false);
    expect(seedDataset.properties).toEqual([]);
    expect(seedDataset.providers).toEqual([]);
    expect(seedDataset.reviews).toEqual([]);
    expect(seedDataset.routes).toEqual([]);
    expect(seedDataset.agent).toBeUndefined();
  });
});
