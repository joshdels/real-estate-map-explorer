import type { PanoramaPoint, Property, PropertyImage } from "@/lib/types";

export function listingImages(property: Property): PropertyImage[] {
  return [...(property.media?.images ?? [])].sort((a, b) => a.order - b.order);
}

export function listingPanoramaPoints(property: Property): PanoramaPoint[] {
  const points = property.media?.panoramaPoints ?? [];
  if (points.length || !property.media?.panoramaUrl) return points;
  return [{
    id: `${property.id}-view-1`,
    coordinates: property.coordinates,
    url: property.media.panoramaUrl,
    title: "360 view",
  }];
}
