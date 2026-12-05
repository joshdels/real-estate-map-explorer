import { describe, expect, it } from "vitest";
import { navigationLoadingTarget } from "@/lib/navigation-loading";

describe("navigation loading target", () => {
  it("recognizes lot and parcel-map navigation", () => {
    expect(navigationLoadingTarget("/property/property-017")).toBe("lot");
    expect(navigationLoadingTarget("/explore")).toBe("map");
    expect(navigationLoadingTarget("/", "View parcels")).toBe("map");
    expect(navigationLoadingTarget("/providers")).toBeNull();
  });
});
