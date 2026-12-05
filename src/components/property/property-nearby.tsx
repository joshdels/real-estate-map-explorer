"use client";

import { useEffect, useRef, useState } from "react";
import {
  GraduationCap,
  Bus,
  ForkKnife,
  Coffee,
  ShoppingCart,
  FirstAidKit,
  Bank,
  type Icon,
} from "@phosphor-icons/react";
import {
  NEARBY_CATEGORIES,
  fetchNearbyPlaces,
  formatDistance,
  toggleNearbyCategory,
  type NearbyCategory,
  type NearbyPlace,
} from "@/lib/nearby";
import { PropertyMiniMap, type BasemapKey } from "@/components/property/property-mini-map";
import type { Coordinate } from "@/lib/types";

const CATEGORY_ICON: Record<NearbyCategory, Icon> = {
  school: GraduationCap,
  transport: Bus,
  dining: ForkKnife,
  cafe: Coffee,
  groceries: ShoppingCart,
  health: FirstAidKit,
  finance: Bank,
};

const CATEGORY_LABEL = new Map(NEARBY_CATEGORIES.map((c) => [c.category, c.label]));

const BASEMAPS: { key: BasemapKey; label: string }[] = [
  { key: "imagery", label: "Satellite" },
  { key: "roads", label: "Roads" },
  { key: "osm", label: "Street map" },
];

type Status = "loading" | "ready" | "empty" | "error";

export function PropertyNearby({
  id,
  coordinates,
  polygon,
}: {
  id: string;
  coordinates: Coordinate;
  polygon: Coordinate[];
}) {
  const [basemap, setBasemap] = useState<BasemapKey>("imagery");
  const [active, setActive] = useState<NearbyCategory[]>([]);
  // Places come from the backend cache. While the backend is still building a
  // listing's places it reports "pending", so we poll a few times.
  const [places, setPlaces] = useState<NearbyPlace[]>([]);
  const [status, setStatus] = useState<Status>("loading");
  const mapWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Poll while the backend builds the places: ~5 tries, 2.5s apart.
    const attempt = (remaining: number, refreshEmpty = false) => {
      fetchNearbyPlaces({ id, coordinates }, controller.signal, refreshEmpty)
        .then((result) => {
          if (cancelled) return;
          if (result.source === "pending" && remaining > 0) {
            const delay = Math.min(Math.max(result.retryAfterMs ?? 2500, 1000), 10_000);
            timer = setTimeout(() => attempt(remaining - 1), delay);
            return;
          }
          setPlaces(result.places);
          setStatus(
            result.places.length > 0
              ? "ready"
              : result.source === "empty"
                ? "empty"
                : "error",
          );
        })
        .catch(() => {
          if (!cancelled) setStatus("error");
        });
    };
    attempt(5, true);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      controller.abort();
    };
  }, [id, coordinates]);

  const toggleCategory = (category: NearbyCategory) => {
    setActive((current) => toggleNearbyCategory(current, category));
    // Bring the map into view so the pan to the chosen places is visible.
    mapWrapRef.current?.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "nearest" });
  };

  // Group for the premium two-column list, in the configured category order.
  const groups = NEARBY_CATEGORIES.map(({ category }) => ({
    category,
    items: places.filter((place) => place.category === category),
  })).filter((group) => group.items.length > 0);

  return (
    <div className="detail-nearby">
      <div ref={mapWrapRef}>
        <PropertyMiniMap
          coordinates={coordinates}
          polygon={polygon}
          nearby={places}
          activeCategories={active}
          basemap={basemap}
        />
      </div>

      <div className="detail-map-controls">
        <div className="detail-map-toolbar" role="group" aria-label="Map layer">
          {BASEMAPS.map((option) => (
            <button
              key={option.key}
              type="button"
              className="detail-map-layer"
              aria-pressed={basemap === option.key}
              onClick={() => setBasemap(option.key)}
            >
              {option.label}
            </button>
          ))}
        </div>
        <p className="detail-map-credit">{basemap === "osm" ? "© OpenStreetMap" : "© Esri"}</p>
      </div>

      {/* Legend and filter: the important neighbourhood categories. */}
      <div className="detail-nearby-chips" role="group" aria-label="Filter nearby places by category">
        <button
          type="button"
          className="detail-nearby-chip"
          aria-pressed={active.length === 0}
          onClick={() => setActive([])}
        >
          All
        </button>
        {NEARBY_CATEGORIES.map(({ category, label }) => {
          const Glyph = CATEGORY_ICON[category];
          const count = places.filter((place) => place.category === category).length;
          return (
            <button
              key={category}
              type="button"
              className={`detail-nearby-chip detail-nearby-chip-${category}`}
              aria-pressed={active.includes(category)}
              disabled={count === 0}
              onClick={() => toggleCategory(category)}
            >
              <Glyph aria-hidden="true" /> {label}
              {count > 0 ? <span className="detail-nearby-chip-count">{count}</span> : null}
            </button>
          );
        })}
      </div>

      <p className="detail-note" role="status" aria-live="polite">
        {status === "loading"
          ? "Finding nearby places from OpenStreetMap…"
          : status === "ready"
            ? "Nearby places from OpenStreetMap, by straight-line distance from the lot."
            : status === "empty"
              ? "No mapped nearby places were found within 1.5 km."
            : "Nearby places are unavailable right now."}
      </p>

      <div className="detail-nearby-groups">
        {(active.length > 0 ? groups.filter((group) => active.includes(group.category)) : groups).map((group) => {
          const Glyph = CATEGORY_ICON[group.category];
          return (
            <section key={group.category} className={`detail-nearby-group detail-nearby-group-${group.category}`} aria-label={CATEGORY_LABEL.get(group.category)}>
              <h3 className="detail-nearby-group-head">
                <span className="detail-nearby-group-icon" aria-hidden="true"><Glyph /></span>
                {CATEGORY_LABEL.get(group.category)}
                <span className="detail-nearby-group-count">{group.items.length} nearby</span>
              </h3>
              <ul className="detail-nearby-group-list">
                {group.items.map((place) => (
                  <li key={place.id} className="detail-nearby-row">
                    <span className="detail-nearby-row-name">{place.name}</span>
                    <span className="detail-nearby-row-meta">
                      {formatDistance(place.distanceM)} · {place.subtype}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}

function reducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
