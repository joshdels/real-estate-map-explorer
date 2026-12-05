import { describe, expect, it } from "vitest";
import { googleMapsDirectionsUrl } from "@/lib/directions";

describe("Google Maps directions", () => {
  it("builds a driving-directions URL for the lot coordinate", () => {
    const url = new URL(googleMapsDirectionsUrl([11.608, 125.433]));

    expect(url.origin).toBe("https://www.google.com");
    expect(url.pathname).toBe("/maps/dir/");
    expect(url.searchParams.get("api")).toBe("1");
    expect(url.searchParams.get("destination")).toBe("11.608,125.433");
    expect(url.searchParams.get("travelmode")).toBe("driving");
  });
});
