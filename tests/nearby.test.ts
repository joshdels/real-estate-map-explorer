import { describe, expect, it } from "vitest";
import {
  distanceMeters,
  formatDistance,
  toggleNearbyCategory,
} from "@/lib/nearby";

describe("nearby helpers", () => {
  it("formats distances", () => {
    expect(formatDistance(240)).toBe("240 m");
    expect(formatDistance(1200)).toBe("1.2 km");
  });

  it("measures distance between points", () => {
    expect(distanceMeters([14.65, 121.05], [14.65, 121.05])).toBe(0);
    expect(distanceMeters([14.65, 121.05], [14.66, 121.05])).toBeGreaterThan(1000);
  });

  it("builds an inclusive multi-category filter and returns to All", () => {
    expect(toggleNearbyCategory([], "school")).toEqual(["school"]);
    expect(toggleNearbyCategory(["school"], "transport")).toEqual(["school", "transport"]);
    expect(toggleNearbyCategory(["school", "transport"], "school")).toEqual(["transport"]);
    expect(toggleNearbyCategory(["transport"], "transport")).toEqual([]);
  });
});
