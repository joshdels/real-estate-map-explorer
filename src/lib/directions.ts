import type { Coordinate } from "@/lib/types";

/** Google Maps directions URL that lets Maps choose the user's current origin. */
export function googleMapsDirectionsUrl(coordinates: Coordinate): string {
  const [latitude, longitude] = coordinates;
  const destination = `${latitude},${longitude}`;
  const params = new URLSearchParams({
    api: "1",
    destination,
    travelmode: "driving",
  });
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}
