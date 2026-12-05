import type { Coordinate, Property } from "@/lib/types";

/**
 * Nearby neighbourhood places for a lot detail page.
 *
 * Places come from the Django backend (`GET /api/v1/properties/{id}/nearby`),
 * which stores real OpenStreetMap amenities per listing and refreshes them in
 * the background with Celery. The map reads them instantly from that cache
 * instead of calling OpenStreetMap live. If the backend has not fetched a
 * listing's places yet it responds with `source: "pending"`, and the caller
 * retries shortly. No illustrative sample data is shown.
 */

export type NearbyCategory =
  | "school"
  | "transport"
  | "dining"
  | "cafe"
  | "groceries"
  | "health"
  | "finance";

export interface NearbyPlace {
  id: string;
  name: string;
  category: NearbyCategory;
  /** Short descriptor shown after the distance, e.g. "Supermarket". */
  subtype: string;
  coordinates: Coordinate;
  /** Straight-line distance from the lot, in metres. */
  distanceM: number;
}

export interface NearbyCategoryMeta {
  category: NearbyCategory;
  label: string;
  /** Phosphor icon name (regular weight) for the imperative map pins. */
  icon: string;
}

export interface NearbyResult {
  places: NearbyPlace[];
  /**
   * `osm`: real places served from the backend cache.
   * `pending`: a background fetch was just enqueued; retry shortly.
   * `empty`: the listing is unknown to the backend, or no places were found.
   * `error`: the backend could not be reached.
   */
  source: "osm" | "pending" | "empty" | "error";
  /** Suggested delay before another request while a background build runs. */
  retryAfterMs?: number;
}

export const NEARBY_CATEGORIES: NearbyCategoryMeta[] = [
  { category: "school", label: "Schools", icon: "graduation-cap" },
  { category: "transport", label: "Transit", icon: "bus" },
  { category: "dining", label: "Restaurants", icon: "fork-knife" },
  { category: "cafe", label: "Cafes", icon: "coffee" },
  { category: "groceries", label: "Groceries", icon: "shopping-cart" },
  { category: "health", label: "Healthcare", icon: "first-aid-kit" },
  { category: "finance", label: "Banks", icon: "bank" },
];

const NEARBY_CATEGORY_SET = new Set<string>(NEARBY_CATEGORIES.map((c) => c.category));

/**
 * Toggle one nearby category in a multi-select filter. An empty selection is
 * the inclusive "All" state, so choosing a category from All starts a focused
 * selection and removing the last category returns to All.
 */
export function toggleNearbyCategory(
  selected: readonly NearbyCategory[],
  category: NearbyCategory,
): NearbyCategory[] {
  if (selected.includes(category)) {
    return selected.filter((item) => item !== category);
  }
  return [...selected, category];
}

/** Metres between two lat/lng points (equirectangular approximation). */
export function distanceMeters(a: Coordinate, b: Coordinate): number {
  const R = 6371000;
  const toRad = (value: number) => (value * Math.PI) / 180;
  const meanLat = toRad((a[0] + b[0]) / 2);
  const dLat = toRad(b[0] - a[0]);
  const dLng = toRad(b[1] - a[1]) * Math.cos(meanLat);
  return Math.round(Math.sqrt(dLat * dLat + dLng * dLng) * R);
}

/** Human distance label, e.g. "240 m" or "1.2 km". */
export function formatDistance(distanceM: number): string {
  if (distanceM < 1000) return `${distanceM} m`;
  return `${(distanceM / 1000).toFixed(1)} km`;
}

function apiBase(): string | null {
  return process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") || null;
}

interface BackendNearbyPlace {
  id: string;
  name: string;
  category: string;
  subtype?: string;
  coordinates: [number, number];
  distanceM: number;
}

function toNearbyPlace(raw: BackendNearbyPlace): NearbyPlace | null {
  if (
    !raw ||
    typeof raw.id !== "string" ||
    !NEARBY_CATEGORY_SET.has(raw.category) ||
    !Array.isArray(raw.coordinates) ||
    raw.coordinates.length !== 2
  ) {
    return null;
  }
  return {
    id: raw.id,
    name: typeof raw.name === "string" ? raw.name : "",
    category: raw.category as NearbyCategory,
    subtype: typeof raw.subtype === "string" ? raw.subtype : "",
    coordinates: [Number(raw.coordinates[0]), Number(raw.coordinates[1])],
    distanceM: Number(raw.distanceM) || 0,
  };
}

/**
 * Fetch a listing's nearby places from the backend cache. Resolves to
 * `source: "pending"` while the backend is still building them, and
 * `source: "error"` if the backend cannot be reached. Never returns sample data.
 */
export async function fetchNearbyPlaces(
  property: Pick<Property, "id" | "coordinates">,
  signal?: AbortSignal,
  refreshEmpty = false,
): Promise<NearbyResult> {
  const base = apiBase();
  if (!base) return { places: [], source: "error" };

  const request = new AbortController();
  const timeout = setTimeout(() => request.abort(), 12_000);
  const abortRequest = () => request.abort();
  signal?.addEventListener("abort", abortRequest);

  try {
    const response = await fetch(
      `${base}/api/v1/properties/${encodeURIComponent(property.id)}/nearby${refreshEmpty ? "?refresh=1" : ""}`,
      { signal: request.signal },
    );
    if (!response.ok) return { places: [], source: "error" };
    const body = (await response.json()) as {
      places?: BackendNearbyPlace[];
      source?: string;
      retryAfterMs?: number;
    };
    const places = (body.places ?? [])
      .map(toNearbyPlace)
      .filter((place): place is NearbyPlace => place !== null);
    const source =
      body.source === "osm" ||
      body.source === "pending" ||
      body.source === "empty" ||
      body.source === "error"
        ? body.source
        : places.length > 0
          ? "osm"
          : "empty";
    const retryAfterMs = Number(body.retryAfterMs);
    return {
      places,
      source,
      ...(Number.isFinite(retryAfterMs) && retryAfterMs > 0 ? { retryAfterMs } : {}),
    };
  } catch (error) {
    if (signal?.aborted) throw error;
    return { places: [], source: "error" };
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", abortRequest);
  }
}

// --- Road routing (OSRM public demo, walking profile) ------------------------

/** Cached route geometry persists in localStorage for this long. */
const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function readStored<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const entry = JSON.parse(raw) as { at: number; value: T };
    if (!entry || Date.now() - entry.at > CACHE_TTL_MS) {
      localStorage.removeItem(key);
      return null;
    }
    return entry.value;
  } catch {
    return null;
  }
}

function writeStored<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify({ at: Date.now(), value }));
  } catch {
    // Storage may be unavailable (private mode); caching is best-effort.
  }
}

function routeCacheKey(from: Coordinate, to: Coordinate): string {
  return `nearby:route:${from[0].toFixed(4)},${from[1].toFixed(4)}>${to[0].toFixed(4)},${to[1].toFixed(4)}`;
}

const OSRM_ROUTE_URL = "https://router.project-osrm.org/route/v1/foot";
const OSRM_TIMEOUT_MS = 8_000;

/**
 * Fetches a walking route that follows roads/paths between two points using the
 * public OSRM demo server. Returns the route geometry as GeoJSON-order
 * `[lng, lat]` positions, or `null` on failure so callers keep a straight line.
 * The demo server is rate limited and unsuitable for production use.
 */
export async function fetchWalkingRoute(
  from: Coordinate,
  to: Coordinate,
  signal?: AbortSignal,
): Promise<[number, number][] | null> {
  const routeKey = routeCacheKey(from, to);
  const cachedRoute = readStored<[number, number][]>(routeKey);
  if (cachedRoute) return cachedRoute;

  const coords = `${from[1]},${from[0]};${to[1]},${to[0]}`;
  const url = `${OSRM_ROUTE_URL}/${coords}?overview=full&geometries=geojson`;
  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), OSRM_TIMEOUT_MS);
  const onAbort = () => timeout.abort();
  signal?.addEventListener("abort", onAbort);
  try {
    const response = await fetch(url, { signal: timeout.signal });
    if (!response.ok) return null;
    const json = (await response.json()) as {
      routes?: { geometry?: { coordinates?: [number, number][] } }[];
    };
    const line = json.routes?.[0]?.geometry?.coordinates;
    if (line && line.length > 1) {
      writeStored(routeKey, line);
      return line;
    }
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onAbort);
  }
}
