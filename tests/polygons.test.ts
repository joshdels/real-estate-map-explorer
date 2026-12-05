import { describe, expect, it } from "vitest";
import { polygonsOverlap } from "@/lib/geo/polygons";

const square = (south: number, west: number, north: number, east: number) =>
  [[south, west], [south, east], [north, east], [north, west]] as [number, number][];

describe("polygon overlap", () => {
  it("detects crossing, contained, and touching lot boundaries", () => {
    expect(polygonsOverlap(square(0, 0, 2, 2), square(1, 1, 3, 3))).toBe(true);
    expect(polygonsOverlap(square(0, 0, 4, 4), square(1, 1, 2, 2))).toBe(true);
    expect(polygonsOverlap(square(0, 0, 1, 1), square(1, 0, 2, 1))).toBe(true);
  });

  it("keeps separate neighboring lots distinct", () => {
    expect(polygonsOverlap(square(0, 0, 1, 1), square(2, 2, 3, 3))).toBe(false);
  });
});
