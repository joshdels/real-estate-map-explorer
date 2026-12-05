import * as maplibregl from "maplibre-gl";
import type {
  GeoJSONSource,
  LngLatBoundsLike,
  MapMouseEvent,
  StyleSpecification,
} from "maplibre-gl";
import type { Feature, FeatureCollection } from "geojson";
import { config } from "@/explorer/config";
import { BasemapControl, TerrainControl } from "@/explorer/map-basemap";
import { phosphorIcon } from "@/explorer/dom";
import { formatCompactPrice, formatCompactPriceRange, formatPrice } from "@/lib/listings";
import { listingPanoramaPoints } from "@/lib/media";
import { fetchNearbyPlaces, fetchWalkingRoute, NEARBY_CATEGORIES, type NearbyPlace, type NearbyResult } from "@/lib/nearby";
import type { ListingBounds } from "@/lib/listings";
import type { Coordinate, Dataset, PanoramaPoint, Property } from "@/lib/types";

const SOURCE_IDS = {
  selection: "property-selection",
  routes: "property-routes",
  draft: "boundary-draft",
  area: "admin-area",
  lots: "lots",
  neighbors: "neighbor-lots",
} as const;

// Lots group into one bubble up to this zoom; zoom past it and every lot pin
// shows on its own. Keep it low enough that street-level views are never
// clustered.
const CLUSTER_MAX_ZOOM = 11;
// Keep a selected lot's parcel outline visible through regional and province
// zooms; only at country scale (the whole Philippines) does it fall back to the
// same price marker or cluster used by every other listing.
const SELECTION_POLYGON_MIN_ZOOM = 7;
const ROUTE_CLUSTER_MAX_ZOOM = 14;

maplibregl.setWorkerUrl("/maplibre-gl-worker.mjs");

export class MapController {
  private readonly map: maplibregl.Map;
  private readonly readyPromise: Promise<void>;
  private readonly markers = new Map<string, maplibregl.Marker>();
  // Clustered lot markers: bubbles reused by cluster id, and the composite-keyed
  // set of markers (lot pins and cluster bubbles) currently on the map.
  private readonly clusterMarkers = new Map<number, maplibregl.Marker>();
  private markersOnScreen = new Map<string, maplibregl.Marker>();
  private activePopup?: maplibregl.Popup;
  private readonly routeMarkers = new Map<string, maplibregl.Marker>();
  private routeMarkersOnScreen = new Map<string, maplibregl.Marker>();
  private readonly measurementMarkers: maplibregl.Marker[] = [];
  private readonly panoramaMarkers: maplibregl.Marker[] = [];
  private panoramaPropertyId?: string;
  private readonly boundaryEditMarkers: maplibregl.Marker[] = [];
  private readonly panoramaEditMarkers: maplibregl.Marker[] = [];
  private boundaryEditPoints: Coordinate[] = [];
  private boundaryEditChange?: (points: Coordinate[]) => void;
  // Vertices a boundary click can snap onto: the lot being drawn or edited, plus
  // neighboring lot corners. Pixel-based so snapping feels the same at any zoom.
  private draftPoints: Coordinate[] = [];
  private neighborVertices: Coordinate[] = [];
  private snapClicks = false;
  private static readonly SNAP_PIXELS = 14;
  private data!: Dataset;
  private selectedProperty?: Property;
  private peekedId?: string;
  private mapClickHandler?: (point: Coordinate) => void;
  private routePropertyId?: string;
  private routePlaces: NearbyPlace[] = [];
  private routeLookup?: AbortController;
  private routeSelectHandler: (place: NearbyPlace) => void = () => undefined;
  private nearbySelectionPopup?: maplibregl.Popup;
  private routeOriginMarker?: maplibregl.Marker;
  private measurementPropertyId?: string;
  private loaded = false;
  private areaFeature?: Feature;
  private propertySelectHandler?: (property: Property) => void;

  constructor(container: string | HTMLElement = "map") {
    this.map = new maplibregl.Map({
      container,
      style: satelliteStyle(),
      center: toLngLat(config.center),
      zoom: config.zoom,
      minZoom: 3,
      maxZoom: config.maxZoom,
      maxPitch: 75,
      attributionControl: false,
      fadeDuration: 0,
    });
    // All controls share the bottom-right stack so they never overlap and stay
    // responsive. MapLibre prepends in bottom corners, so the last added sits on
    // top: order becomes zoom, then 3D, then the basemap switcher.
    this.map.addControl(new BasemapControl(), "bottom-right");
    this.map.addControl(new TerrainControl(), "bottom-right");
    this.map.addControl(
      new maplibregl.NavigationControl({ showCompass: false, visualizePitch: false }),
      "bottom-right",
    );
    this.readyPromise = new Promise((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(fallback);
        resolve();
      };
      const fallback = window.setTimeout(finish, 8_000);
      this.map.once("idle", finish);
    });
    this.map.on("load", () => {
      this.loaded = true;
      this.observeContainerSize();
      this.addOverlaySources();
      this.syncSelection();
      this.syncArea();
      // If data arrived before the style loaded, re-feed the lot source now.
      if (this.data) this.render(this.data);
    });
    this.map.on("click", (event: MapMouseEvent) =>
      this.mapClickHandler?.(
        this.snapClicks
          ? this.snapCoordinate([event.lngLat.lat, event.lngLat.lng])
          : [event.lngLat.lat, event.lngLat.lng],
      ),
    );
    this.map.on("render", () => this.updateRouteMarkers());
    this.map.on("zoom", () => this.syncSelectedZoomStyle());
  }

  destroy(): void {
    this.activePopup?.remove();
    this.map.remove();
  }

  /** Resolves after the base map has finished its first render and tile requests. */
  whenReady(): Promise<void> {
    return this.readyPromise;
  }

  invalidateSize(): void {
    // The map is hidden in list view; recompute dimensions when it reappears.
    requestAnimationFrame(() => this.map.resize());
  }

  // MapLibre only tracks window resizes, so container size changes that are not
  // tied to the window (panel width breakpoints, the header, list/map toggles)
  // leave the canvas the old size and expose blank tile gaps at the edges.
  // A ResizeObserver resizes the map whenever its own box changes.
  private observeContainerSize(): void {
    if (typeof ResizeObserver === "undefined") return;
    const container = this.map.getContainer();
    let frame = 0;
    const observer = new ResizeObserver(() => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        this.map.resize();
      });
    });
    observer.observe(container);
  }

  onViewportChange(handler: () => void): void {
    this.map.on("moveend", handler);
  }

  onPropertySelect(handler: (property: Property) => void): void {
    this.propertySelectHandler = handler;
  }

  viewportBounds(): ListingBounds {
    const bounds = this.map.getBounds();
    return {
      west: bounds.getWest(),
      south: bounds.getSouth(),
      east: bounds.getEast(),
      north: bounds.getNorth(),
    };
  }

  render(data: Dataset): void {
    this.data = data;
    this.activePopup?.remove();
    this.activePopup = undefined;
    // A new filtered result set is a new browsing context. Restore any hidden
    // selected price before rebuilding its marker.
    this.clearSelection();
    this.clearPropertyMarkers();
    data.properties.forEach((property) => {
      const element = lotMarker(property);
      const content = lotPopup(property);
      const popup = new maplibregl.Popup({
        anchor: "bottom",
        closeButton: false,
        closeOnClick: false,
        maxWidth: "320px",
        offset: 18,
      }).setDOMContent(content);
      let closeTimer: number | undefined;
      const closePreview = () => {
        window.clearTimeout(closeTimer);
        closeTimer = window.setTimeout(() => {
          element.classList.remove("lot-label-peek");
          if (this.activePopup === popup) {
            popup.remove();
            this.activePopup = undefined;
          }
        }, 180);
      };
      const showPreview = () => {
        window.clearTimeout(closeTimer);
        if (this.mapClickHandler || this.selectedProperty?.id === property.id) return;
        if (this.activePopup && this.activePopup !== popup) this.activePopup.remove();
        this.activePopup = popup;
        element.classList.add("lot-label-peek");
        if (!popup.isOpen()) popup.setLngLat(toLngLat(property.coordinates)).addTo(this.map);
      };
      const showDetails = () => {
        window.clearTimeout(closeTimer);
        element.classList.remove("lot-label-peek");
        // Keep the hover preview visible during the camera move, then remove it
        // once the map reaches the close lot view.
        this.map.once("moveend", () => {
          popup.remove();
          if (this.activePopup === popup) this.activePopup = undefined;
        });
        this.propertySelectHandler?.(property);
      };
      element.addEventListener("pointerenter", showPreview);
      element.addEventListener("pointerleave", closePreview);
      element.addEventListener("focus", showPreview);
      element.addEventListener("blur", closePreview);
      element.addEventListener("click", (event) => {
        // Prevent Marker#setPopup from also opening its floating preview. A lot
        // click has one outcome: focus it and open the full details panel.
        event.stopImmediatePropagation();
        if (this.mapClickHandler) {
          return;
        }
        showDetails();
      });
      element.addEventListener("keypress", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          event.stopImmediatePropagation();
          showDetails();
        }
      });
      content.addEventListener("pointerenter", () => window.clearTimeout(closeTimer));
      content.addEventListener("pointerleave", closePreview);
      // Built but not added here: updateClusters() adds each pin only when it is
      // not swallowed by a cluster at the current zoom.
      const marker = new maplibregl.Marker({ element, anchor: "center" })
        .setLngLat(toLngLat(property.coordinates))
        .setPopup(popup);
      popup.on("close", () => {
        if (this.activePopup === popup) this.activePopup = undefined;
      });
      this.markers.set(property.id, marker);
    });

    // Feed the lot points into the cluster source; the render handler turns the
    // result into bubbles and pins.
    this.setSourceData(
      SOURCE_IDS.lots,
      featureCollection(
        data.properties.map((property) => ({
          type: "Feature",
          properties: { id: property.id, price: property.price },
          geometry: { type: "Point", coordinates: toLngLat(property.coordinates) },
        })),
      ),
    );
    this.updateClusters();
  }

  // Sync lot markers to the cluster source: grouped lots show a numbered bubble,
  // single lots show their pin, and bubbles zoom in to split on click.
  private updateClusters(): void {
    if (!this.loaded) return;
    const src = this.map.getSource(SOURCE_IDS.lots) as GeoJSONSource | undefined;
    if (!src || !this.map.isSourceLoaded(SOURCE_IDS.lots)) return;
    const next = new Map<string, maplibregl.Marker>();
    for (const feature of this.map.querySourceFeatures(SOURCE_IDS.lots)) {
      if (feature.geometry.type !== "Point") continue;
      const [lng, lat] = feature.geometry.coordinates as [number, number];
      const props = feature.properties as Record<string, unknown>;

      if (props.cluster) {
        const clusterId = props.cluster_id as number;
        const count = props.point_count as number;
        const minPrice = Number(props.minPrice);
        const maxPrice = Number(props.maxPrice);
        const key = `c${clusterId}`;
        let marker = this.clusterMarkers.get(clusterId);
        if (!marker) {
          const element = lotClusterMarker(count, minPrice, maxPrice);
          element.addEventListener("click", () => {
            src
              .getClusterExpansionZoom(clusterId)
              .then((zoom) =>
                this.map.easeTo({
                  center: [lng, lat],
                  zoom: zoom ?? this.map.getZoom() + 2,
                  duration: reducedMotion() ? 0 : 500,
                }),
              )
              .catch(() => undefined);
          });
          marker = new maplibregl.Marker({ element, anchor: "center" }).setLngLat([lng, lat]);
          this.clusterMarkers.set(clusterId, marker);
        } else {
          const root = marker.getElement();
          const label = root.querySelector(".lot-cluster-count");
          if (label) label.textContent = String(count);
          const range = root.querySelector(".lot-cluster-range");
          if (range && Number.isFinite(minPrice) && Number.isFinite(maxPrice)) {
            range.textContent = formatCompactPriceRange(minPrice, maxPrice);
          }
        }
        next.set(key, marker);
        if (!this.markersOnScreen.has(key)) marker.addTo(this.map);
      } else {
        const id = String(props.id);
        const key = `p${id}`;
        const marker = this.markers.get(id);
        if (!marker) continue;
        next.set(key, marker);
        if (!this.markersOnScreen.has(key)) marker.addTo(this.map);
      }
    }
    for (const [key, marker] of this.markersOnScreen) {
      if (!next.has(key)) marker.remove();
    }
    this.markersOnScreen = next;
  }

  focus(property: Property): void {
    this.highlight(property);
    this.map.fitBounds(coordinateBounds(property.polygon), {
      padding: selectionPadding(),
      maxZoom: 21,
      duration: reducedMotion() ? 0 : 700,
    });
  }

  openPreview(property: Property): void {
    this.focus(property);
    const marker = this.markers.get(property.id);
    const popup = marker?.getPopup();
    if (!marker || !popup) return;
    // The pin may be inside a cluster; ensure it is on the map before its popup.
    const key = `p${property.id}`;
    if (!this.markersOnScreen.has(key)) {
      marker.addTo(this.map);
      this.markersOnScreen.set(key, marker);
    }
    if (this.activePopup && this.activePopup !== popup) this.activePopup.remove();
    this.activePopup = popup;
    if (!popup.isOpen()) popup.addTo(this.map);
  }

  // Hover highlight driven by the side list. Marks a marker without selecting
  // it, so moving the pointer over a card makes its map pin stand out. Pass null
  // to clear.
  peek(propertyId: string | null): void {
    const next = propertyId ?? undefined;
    if (this.peekedId === next) return;
    if (this.peekedId)
      this.markers.get(this.peekedId)?.getElement().classList.remove("lot-label-peek");
    this.peekedId = next;
    if (this.peekedId)
      this.markers.get(this.peekedId)?.getElement().classList.add("lot-label-peek");
  }

  private highlight(property: Property): void {
    this.clearSelection();
    this.selectedProperty = property;
    this.syncSelectedZoomStyle();
    this.syncSelection();
  }

  private syncSelectedZoomStyle(): void {
    if (!this.selectedProperty) return;
    this.markers
      .get(this.selectedProperty.id)
      ?.getElement()
      .classList.toggle(
        "lot-label-selected",
        this.map.getZoom() >= SELECTION_POLYGON_MIN_ZOOM,
      );
  }

  clearSelection(): void {
    this.hideMeasurements();
    this.hideRoutes();
    this.hidePanoramas();
    if (this.selectedProperty)
      this.markers
        .get(this.selectedProperty.id)
        ?.getElement()
        .classList.remove("lot-label-selected");
    this.selectedProperty = undefined;
    this.setSourceData(SOURCE_IDS.selection, featureCollection([]));
  }

  showAll(): void {
    this.clearSelection();
    const coords = this.data.properties.map((item) => item.coordinates);
    if (coords.length)
      this.map.fitBounds(coordinateBounds(coords), {
        padding:
          innerWidth > 900
            ? { top: 80, right: 80, bottom: 80, left: 80 }
            : 80,
        maxZoom: config.zoom,
        duration: reducedMotion() ? 0 : 700,
      });
    else
      this.map.easeTo({
        center: toLngLat(config.center),
        zoom: config.zoom,
        duration: reducedMotion() ? 0 : 700,
      });
  }

  /** Frame an arbitrary bounding box ([west, south, east, north]), e.g. the whole country. */
  frameBounds(bbox: [number, number, number, number]): void {
    this.map.fitBounds(
      [
        [bbox[0], bbox[1]],
        [bbox[2], bbox[3]],
      ],
      {
        padding: innerWidth > 900 ? 48 : 24,
        duration: reducedMotion() ? 0 : 700,
      },
    );
  }

  /**
   * Outlines the selected PSA/NAMRIA administrative area and frames it.
   * Pass no feature to remove the outline. `bbox` is [west, south, east, north].
   */
  showArea(feature?: Feature, bbox?: [number, number, number, number]): void {
    this.areaFeature = feature;
    this.syncArea();
    if (bbox)
      this.map.fitBounds(
        [
          [bbox[0], bbox[1]],
          [bbox[2], bbox[3]],
        ],
        // Roomier, slightly larger padding on the right where the controls sit,
        // so the region outline is framed with breathing room on every side.
        {
          padding: { top: 48, bottom: 48, left: 48, right: 64 },
          maxZoom: 13,
          duration: reducedMotion() ? 0 : 700,
        },
      );
  }

  private syncArea(): void {
    this.setSourceData(
      SOURCE_IDS.area,
      featureCollection(this.areaFeature ? [this.areaFeature] : []),
    );
  }

  setClickMode(
    handler: ((point: Coordinate) => void) | null,
    message?: string,
    snap = false,
  ): void {
    this.mapClickHandler = handler ?? undefined;
    this.snapClicks = Boolean(handler) && snap;
    this.map.getCanvas().style.cursor = handler ? "crosshair" : "";
    this.hint(message);
  }

  // Pull a boundary click onto the nearest existing corner (the lot being drawn
  // and its neighbors) when it lands within a few pixels, so edges meet cleanly.
  private snapCoordinate(point: Coordinate): Coordinate {
    const target = this.map.project(toLngLat(point));
    let best: Coordinate | undefined;
    let bestDistance = MapController.SNAP_PIXELS;
    for (const candidate of [...this.draftPoints, ...this.neighborVertices]) {
      const screen = this.map.project(toLngLat(candidate));
      const distance = Math.hypot(screen.x - target.x, screen.y - target.y);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = candidate;
      }
    }
    return best ? ([...best] as Coordinate) : point;
  }

  showDraft(points: Coordinate[], overlapping = false): void {
    this.draftPoints = points.map((item) => [...item] as Coordinate);
    const features: Feature[] = points.map((point, index) => ({
      type: "Feature",
      properties: { label: String(index + 1), overlapping },
      geometry: { type: "Point", coordinates: toLngLat(point) },
    }));
    if (points.length > 1) {
      const line = [...points, ...(points.length > 2 ? [points[0]] : [])];
      features.push({
        type: "Feature",
        properties: { overlapping },
        geometry: { type: "LineString", coordinates: line.map(toLngLat) },
      });
    }
    this.setSourceData(SOURCE_IDS.draft, featureCollection(features));
  }

  clearDraft(): void {
    this.draftPoints = [];
    this.setSourceData(SOURCE_IDS.draft, featureCollection([]));
    this.setClickMode(null);
  }

  showNeighborLots(properties: Property[]): void {
    this.neighborVertices = properties.flatMap((property) =>
      property.polygon.map((point) => [...point] as Coordinate),
    );
    this.setSourceData(
      SOURCE_IDS.neighbors,
      featureCollection(properties.map((property) => ({
        type: "Feature",
        properties: { id: property.id, title: property.title },
        geometry: {
          type: "Polygon",
          coordinates: [[...property.polygon, property.polygon[0]].map(toLngLat)],
        },
      }))),
    );
  }

  hideNeighborLots(): void {
    this.neighborVertices = [];
    this.setSourceData(SOURCE_IDS.neighbors, featureCollection([]));
  }

  startBoundaryEdit(points: Coordinate[], onChange: (points: Coordinate[]) => void): void {
    this.stopBoundaryEdit();
    this.boundaryEditPoints = points.map((point) => [...point] as Coordinate);
    this.boundaryEditChange = onChange;
    this.renderBoundaryEditMarkers();
    this.showDraft(this.boundaryEditPoints);
    this.setClickMode((point) => {
      this.boundaryEditPoints.push(point);
      this.renderBoundaryEditMarkers();
      this.showDraft(this.boundaryEditPoints);
      this.boundaryEditChange?.(this.boundaryEditPoints.map((item) => [...item] as Coordinate));
    }, "Drag a numbered corner, press a small plus between corners, or click the map to add a point.", true);
  }

  stopBoundaryEdit(): void {
    this.boundaryEditMarkers.splice(0).forEach((marker) => marker.remove());
    this.boundaryEditPoints = [];
    this.boundaryEditChange = undefined;
    this.clearDraft();
  }

  startPanoramaEdit(points: PanoramaPoint[], onChange: (points: PanoramaPoint[]) => void): void {
    this.stopPanoramaEdit();
    const draft = points.map((point) => ({ ...point, coordinates: [...point.coordinates] as Coordinate }));
    const render = () => {
      this.panoramaEditMarkers.splice(0).forEach((marker) => marker.remove());
      draft.forEach((point, index) => {
        const handle = document.createElement("button");
        handle.type = "button";
        handle.className = "panorama-edit-point";
        handle.setAttribute("aria-label", `Move 360 view ${index + 1}`);
        const marker = new maplibregl.Marker({ element: handle, anchor: "center", draggable: true })
          .setLngLat(toLngLat(point.coordinates))
          .addTo(this.map);
        marker.on("dragend", () => {
          const position = marker.getLngLat();
          draft[index] = { ...draft[index], coordinates: [position.lat, position.lng] };
          onChange(draft.map((item) => ({ ...item, coordinates: [...item.coordinates] as Coordinate })));
        });
        this.panoramaEditMarkers.push(marker);
      });
    };
    render();
    this.setClickMode((coordinates) => {
      draft.push({ id: crypto.randomUUID(), coordinates, title: "", url: "" });
      render();
      onChange(draft.map((item) => ({ ...item, coordinates: [...item.coordinates] as Coordinate })));
    }, "Click the map to add a 360 view point");
  }

  stopPanoramaEdit(): void {
    this.panoramaEditMarkers.splice(0).forEach((marker) => marker.remove());
    this.setClickMode(null);
  }

  private renderBoundaryEditMarkers(): void {
    this.boundaryEditMarkers.splice(0).forEach((marker) => marker.remove());
    this.boundaryEditPoints.forEach((point, index) => {
      const handle = document.createElement("button");
      handle.type = "button";
      handle.className = "boundary-edit-handle";
      handle.textContent = String(index + 1);
      handle.setAttribute("aria-label", `Move plot corner ${index + 1}`);
      const marker = new maplibregl.Marker({ element: handle, anchor: "center", draggable: true })
        .setLngLat(toLngLat(point))
        .addTo(this.map);
      marker.on("drag", () => {
        const position = marker.getLngLat();
        this.boundaryEditPoints[index] = [position.lat, position.lng];
        this.showDraft(this.boundaryEditPoints);
        this.boundaryEditChange?.(this.boundaryEditPoints.map((item) => [...item] as Coordinate));
      });
      this.boundaryEditMarkers.push(marker);
      const nextIndex = (index + 1) % this.boundaryEditPoints.length;
      const next = this.boundaryEditPoints[nextIndex];
      const midpoint: Coordinate = [(point[0] + next[0]) / 2, (point[1] + next[1]) / 2];
      const add = document.createElement("button");
      add.type = "button";
      add.className = "boundary-edit-midpoint";
      add.append(phosphorIcon("plus"));
      add.setAttribute("aria-label", `Add a point between corners ${index + 1} and ${nextIndex + 1}`);
      add.addEventListener("click", (event) => {
        event.stopPropagation();
        this.boundaryEditPoints.splice(index + 1, 0, midpoint);
        this.renderBoundaryEditMarkers();
        this.showDraft(this.boundaryEditPoints);
        this.boundaryEditChange?.(this.boundaryEditPoints.map((item) => [...item] as Coordinate));
      });
      this.boundaryEditMarkers.push(
        new maplibregl.Marker({ element: add, anchor: "center" }).setLngLat(toLngLat(midpoint)).addTo(this.map),
      );
    });
  }

  async toggleRoutes(
    property: Property,
    onLoaded: (result: NearbyResult) => void,
    onSelect: (place: NearbyPlace) => void,
  ): Promise<boolean> {
    if (this.routePropertyId === property.id) {
      this.hideRoutes();
      return false;
    }
    this.hideRoutes();
    this.routePropertyId = property.id;
    const lookup = new AbortController();
    this.routeLookup = lookup;
    // Read nearby places from the backend cache. On a listing's first view the
    // backend reports "pending" while it builds them, so poll a few times
    // instead of giving up and closing the panel.
    // A deliberate Routes click may refresh an empty or failed cache once.
    // Polling below stays read-only so it cannot enqueue an infinite job loop.
    let result = await fetchNearbyPlaces(property, lookup.signal, true).catch(() => undefined);
    let remaining = 5;
    while (result && result.source === "pending" && remaining > 0) {
      if (lookup.signal.aborted || this.routePropertyId !== property.id) return false;
      await sleep(2500, lookup.signal);
      if (lookup.signal.aborted || this.routePropertyId !== property.id) return false;
      result = await fetchNearbyPlaces(property, lookup.signal).catch(() => undefined);
      remaining -= 1;
    }
    if (!result || lookup.signal.aborted || this.routePropertyId !== property.id) return false;
    if (result.places.length === 0) {
      // Keep the panel open with a clear message instead of closing it.
      this.routePlaces = [];
      this.setSourceData(SOURCE_IDS.routes, featureCollection([]));
      onLoaded(result);
      return true;
    }
    onLoaded(result);
    this.routePlaces = result.places;
    this.showRouteOrigin(property);
    const features: Feature[] = [];
    const points = [property.coordinates];
    result.places.forEach((place) => {
      features.push({
        type: "Feature",
        properties: { category: place.category },
        geometry: {
          type: "LineString",
          coordinates: [property.coordinates, place.coordinates].map(toLngLat),
        },
      });
      points.push(place.coordinates);
    });
    this.updateRoutePlaceSources([]);
    this.routeSelectHandler = onSelect;
    if (!features.length) return false;
    // Do not draw straight lines on first paint: show the pins immediately and
    // let each line appear as its road-following route resolves. This avoids the
    // off-looking straight-line flash before routing completes.
    this.setSourceData(SOURCE_IDS.routes, featureCollection([]));
    this.map.setPadding(emptyPadding());
    this.map.fitBounds(coordinateBounds(points), {
      padding: routePanelPadding(),
      maxZoom: 14,
      duration: reducedMotion() ? 0 : 700,
    });
    void this.traceRoadRoutes(property, result.places, features, lookup);
    return true;
  }

  /**
   * Resolves each route as an OSRM walking route that follows roads and paths,
   * then draws it. Runs with small concurrency to respect the demo server and
   * renders each line as it resolves. A route that fails falls back to a direct
   * line, but only once its attempt completes, never as an initial flash.
   */
  private async traceRoadRoutes(
    property: Property,
    places: NearbyPlace[],
    features: Feature[],
    lookup: AbortController,
  ): Promise<void> {
    const concurrency = 4;
    let index = 0;
    const done = new Set<number>();
    const render = () => {
      if (lookup.signal.aborted || this.routePropertyId !== property.id) return;
      this.setSourceData(
        SOURCE_IDS.routes,
        featureCollection(features.filter((_, i) => done.has(i))),
      );
    };
    const worker = async (): Promise<void> => {
      while (index < places.length) {
        const current = index++;
        if (lookup.signal.aborted || this.routePropertyId !== property.id) return;
        const line = await fetchWalkingRoute(
          property.coordinates,
          places[current].coordinates,
          lookup.signal,
        );
        if (lookup.signal.aborted || this.routePropertyId !== property.id) return;
        if (line) {
          // OSRM snaps to the nearest road, so bridge the gaps by anchoring the
          // path to the lot at one end and the place marker at the other. This
          // keeps the drawn line visually connected pin to pin.
          (features[current].geometry as { coordinates: number[][] }).coordinates = [
            toLngLat(property.coordinates),
            ...line,
            toLngLat(places[current].coordinates),
          ];
        }
        // Mark done either way (road on success, direct line on failure) and
        // draw it now that its route attempt has finished.
        done.add(current);
        render();
      }
    };
    await Promise.all(Array.from({ length: concurrency }, worker));
  }

  private updateRoutePlaceSources(categories: readonly NearbyPlace["category"][]): void {
    this.routeMarkers.forEach((marker) => marker.remove());
    this.routeMarkers.clear();
    this.routeMarkersOnScreen.clear();
    NEARBY_CATEGORIES.forEach(({ category }) => {
      const source = this.map.getSource(routePlaceSourceId(category)) as GeoJSONSource | undefined;
      if (!source) return;
      const visible = categories.length === 0 || categories.includes(category);
      source.setData(featureCollection(visible
        ? this.routePlaces.filter((place) => place.category === category).map((place) => ({
            type: "Feature",
            properties: { pid: place.id, category },
            geometry: { type: "Point", coordinates: toLngLat(place.coordinates) },
          }))
        : []));
    });
  }

  private showRouteOrigin(property: Property): void {
    this.routeOriginMarker?.remove();
    const element = document.createElement("div");
    element.className = "route-origin-pin";
    element.setAttribute("role", "img");
    element.setAttribute("aria-label", `${property.title} location. Routes start here.`);
    element.title = `${property.title}. Route starting point`;
    const body = document.createElement("span");
    body.className = "route-origin-pin-body";
    body.append(phosphorIcon("map-pin"));
    const accent = document.createElement("span");
    accent.className = "route-origin-pin-accent";
    accent.setAttribute("aria-hidden", "true");
    element.append(body, accent);
    this.routeOriginMarker = new maplibregl.Marker({ element, anchor: "bottom" })
      .setLngLat(toLngLat(property.coordinates))
      .addTo(this.map);
  }

  private updateRouteMarkers(): void {
    if (!this.routePropertyId) return;
    const next = new Map<string, maplibregl.Marker>();
    NEARBY_CATEGORIES.forEach(({ category, icon }) => {
      const sourceId = routePlaceSourceId(category);
      const source = this.map.getSource(sourceId) as GeoJSONSource | undefined;
      if (!source) return;
      this.map.querySourceFeatures(sourceId).forEach((feature) => {
        if (feature.geometry.type !== "Point") return;
        const coordinates = feature.geometry.coordinates as [number, number];
        const properties = feature.properties as Record<string, unknown>;
        const clustered = Boolean(properties.cluster);
        const key = clustered
          ? `cluster:${category}:${properties.cluster_id}`
          : `place:${category}:${properties.pid}`;
        let marker = this.routeMarkers.get(key);
        if (!marker) {
          if (clustered) {
            const clusterId = Number(properties.cluster_id);
            const element = nearbyClusterElement(category, icon, Number(properties.point_count));
            element.addEventListener("click", () => {
              source.getClusterExpansionZoom(clusterId).then((zoom) => {
                this.map.setPadding(emptyPadding());
                this.map.easeTo({
                  center: coordinates,
                  zoom: zoom ?? this.map.getZoom() + 2,
                  padding: routePanelPadding(),
                  duration: reducedMotion() ? 0 : 500,
                });
              }).catch(() => undefined);
            });
            marker = new maplibregl.Marker({ element, anchor: "center" });
          } else {
            const place = this.routePlaces.find((item) => item.id === properties.pid);
            if (!place) return;
            const element = document.createElement("button");
            element.type = "button";
            element.className = `nearby-pin nearby-pin-${place.category}`;
            element.dataset.category = place.category;
            element.setAttribute("aria-label", `${place.name}, ${place.subtype}`);
            element.append(phosphorIcon(icon));
            const popup = new maplibregl.Popup({
              anchor: "bottom",
              closeButton: false,
              closeOnClick: false,
              offset: 18,
              className: "nearby-popup",
            }).setDOMContent(nearbyPopupContent(place, icon));
            const show = () => popup.setLngLat(toLngLat(place.coordinates)).addTo(this.map);
            const hide = () => popup.remove();
            element.addEventListener("click", () => {
              this.routeSelectHandler(place);
              this.focusNearby(place);
            });
            element.addEventListener("pointerenter", show);
            element.addEventListener("pointerleave", hide);
            element.addEventListener("focus", show);
            element.addEventListener("blur", hide);
            marker = new maplibregl.Marker({ element, anchor: "center", opacityWhenCovered: 1 });
          }
          marker.setLngLat(coordinates);
          this.routeMarkers.set(key, marker);
        }
        marker.setLngLat(coordinates);
        next.set(key, marker);
        if (!this.routeMarkersOnScreen.has(key)) marker.addTo(this.map);
      });
    });
    this.routeMarkersOnScreen.forEach((marker, key) => {
      if (!next.has(key)) marker.remove();
    });
    this.routeMarkersOnScreen = next;
  }

  focusNearby(place: NearbyPlace): void {
    const category = NEARBY_CATEGORIES.find((item) => item.category === place.category);
    this.nearbySelectionPopup?.remove();
    this.nearbySelectionPopup = new maplibregl.Popup({
      anchor: "bottom",
      closeButton: true,
      offset: 18,
      className: "nearby-popup",
    })
      .setLngLat(toLngLat(place.coordinates))
      .setDOMContent(nearbyPopupContent(place, category?.icon ?? "map-pin"))
      .addTo(this.map);
    this.map.setPadding(emptyPadding());
    this.map.easeTo({
      center: toLngLat(place.coordinates),
      zoom: Math.max(this.map.getZoom(), 16),
      duration: reducedMotion() ? 0 : 600,
      padding: routePanelPadding(),
    });
  }

  /**
   * Filters the route pins and lines to the selected place categories. An empty
   * selection is the inclusive All state. Driven by the nearby panel chips.
   */
  filterRoutes(categories: readonly NearbyPlace["category"][]): void {
    this.updateRoutePlaceSources(categories);
    if (this.map.getLayer("property-routes-line")) {
      this.map.setFilter(
        "property-routes-line",
        categories.length > 0
          ? ["in", ["get", "category"], ["literal", categories]]
          : null,
      );
    }
    const property = this.selectedProperty;
    if (!property) return;
    const visiblePlaces = categories.length > 0
      ? this.routePlaces.filter((place) => categories.includes(place.category))
      : this.routePlaces;
    if (visiblePlaces.length === 0) return;
    this.map.setPadding(emptyPadding());
    this.map.fitBounds(
      coordinateBounds([property.coordinates, ...visiblePlaces.map((place) => place.coordinates)]),
      {
        padding: routePanelPadding(),
        maxZoom: 13.5,
        duration: reducedMotion() ? 0 : 700,
      },
    );
  }

  hideRoutes(): void {
    this.routeLookup?.abort();
    this.routeLookup = undefined;
    this.routeMarkers.forEach((marker) => marker.remove());
    this.routeMarkers.clear();
    this.routeMarkersOnScreen.clear();
    this.nearbySelectionPopup?.remove();
    this.nearbySelectionPopup = undefined;
    this.routeOriginMarker?.remove();
    this.routeOriginMarker = undefined;
    this.routePlaces = [];
    this.routeSelectHandler = () => undefined;
    this.updateRoutePlaceSources([]);
    this.setSourceData(SOURCE_IDS.routes, featureCollection([]));
    this.routePropertyId = undefined;
  }

  toggleMeasurements(property: Property): boolean {
    if (this.measurementPropertyId === property.id) {
      this.hideMeasurements();
      return false;
    }
    this.hideMeasurements();
    this.showLotLayout(property.polygon);
    this.measurementPropertyId = property.id;
    return true;
  }

  hideMeasurements(): void {
    this.measurementMarkers.splice(0).forEach((marker) => marker.remove());
    this.measurementPropertyId = undefined;
  }

  togglePanoramas(property: Property, onOpen: (title: string, url: string) => void): boolean {
    if (this.panoramaPropertyId === property.id) {
      this.hidePanoramas();
      return false;
    }
    this.hidePanoramas();
    const points = listingPanoramaPoints(property);
    points.forEach((point) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "panorama-point";
      button.setAttribute("aria-label", `Open ${point.title}`);
      button.append(phosphorIcon("cube-focus"));
      button.addEventListener("click", () => onOpen(point.title, point.url));
      this.panoramaMarkers.push(new maplibregl.Marker({ element: button, anchor: "center" }).setLngLat(toLngLat(point.coordinates)).addTo(this.map));
    });
    if (!points.length) return false;
    this.panoramaPropertyId = property.id;
    return true;
  }

  hidePanoramas(): void {
    this.panoramaMarkers.splice(0).forEach((marker) => marker.remove());
    this.panoramaPropertyId = undefined;
  }

  private addOverlaySources(): void {
    this.map.addSource(SOURCE_IDS.area, geoJsonSource());
    this.map.addLayer({
      id: "admin-area-fill",
      type: "fill",
      source: SOURCE_IDS.area,
      paint: { "fill-color": "#8b5cf6", "fill-opacity": 0.1 },
    });
    this.map.addLayer({
      id: "admin-area-line",
      type: "line",
      source: SOURCE_IDS.area,
      paint: { "line-color": "#ffffff", "line-width": 2, "line-dasharray": [3, 2] },
    });
    this.map.addSource(SOURCE_IDS.selection, geoJsonSource());
    this.map.addLayer({
      id: "property-selection-fill",
      type: "fill",
      source: SOURCE_IDS.selection,
      minzoom: SELECTION_POLYGON_MIN_ZOOM,
      paint: { "fill-color": "#629aff", "fill-opacity": 0.22 },
    });
    this.map.addLayer({
      id: "property-selection-line",
      type: "line",
      source: SOURCE_IDS.selection,
      minzoom: SELECTION_POLYGON_MIN_ZOOM,
      paint: { "line-color": "#4d8dff", "line-width": 3 },
    });
    this.map.addSource(SOURCE_IDS.routes, geoJsonSource());
    this.map.addLayer({
      id: "property-routes-line",
      type: "line",
      source: SOURCE_IDS.routes,
      paint: {
        // Colour each route line by its place category, matching the map pins
        // and the panel chips/icons.
        "line-color": [
          "match",
          ["get", "category"],
          "school", "#2f73d8",
          "transport", "#6f78f0",
          "dining", "#e0457b",
          "cafe", "#8a5a2b",
          "groceries", "#2f9e52",
          "health", "#e5484d",
          "finance", "#8a4fd8",
          "#0ca6d8",
        ],
        "line-width": 4,
      },
    });
    NEARBY_CATEGORIES.forEach(({ category }) => {
      const sourceId = routePlaceSourceId(category);
      this.map.addSource(sourceId, {
        type: "geojson",
        data: featureCollection([]),
        cluster: true,
        clusterRadius: 52,
        clusterMaxZoom: ROUTE_CLUSTER_MAX_ZOOM,
      });
      this.map.addLayer({
        id: `${sourceId}-probe`,
        type: "circle",
        source: sourceId,
        paint: { "circle-radius": 0, "circle-opacity": 0 },
      });
    });
    this.map.addSource(SOURCE_IDS.draft, geoJsonSource());
    this.map.addSource(SOURCE_IDS.neighbors, geoJsonSource());
    this.map.addLayer({
      id: "neighbor-lots-fill",
      type: "fill",
      source: SOURCE_IDS.neighbors,
      paint: { "fill-color": "#8b5cf6", "fill-opacity": 0.12 },
    });
    this.map.addLayer({
      id: "neighbor-lots-line",
      type: "line",
      source: SOURCE_IDS.neighbors,
      paint: { "line-color": "#c4b5fd", "line-width": 2, "line-dasharray": [2, 1] },
    });
    this.map.addLayer({
      id: "boundary-draft-line",
      type: "line",
      source: SOURCE_IDS.draft,
      paint: {
        "line-color": ["case", ["boolean", ["get", "overlapping"], false], "#e51c2b", "#5286e6"],
        "line-width": 3,
        "line-dasharray": [2.3, 2],
      },
      filter: ["==", ["geometry-type"], "LineString"],
    });
    this.map.addLayer({
      id: "boundary-draft-points",
      type: "circle",
      source: SOURCE_IDS.draft,
      paint: {
        "circle-radius": 7,
        "circle-color": ["case", ["boolean", ["get", "overlapping"], false], "#e51c2b", "#5286e6"],
        "circle-stroke-color": "#ffffff",
        "circle-stroke-width": 2,
      },
      filter: ["==", ["geometry-type"], "Point"],
    });

    // Cluster source for the lot pins. Groups break apart above CLUSTER_MAX_ZOOM
    // so close-in views always show individual lots. The HTML markers are the
    // visible marks; this invisible probe layer just keeps the source queryable.
    this.map.addSource(SOURCE_IDS.lots, {
      type: "geojson",
      data: featureCollection([]),
      cluster: true,
      clusterRadius: 60,
      clusterMaxZoom: CLUSTER_MAX_ZOOM,
      clusterProperties: {
        minPrice: ["min", ["get", "price"]],
        maxPrice: ["max", ["get", "price"]],
      },
    });
    this.map.addLayer({
      id: "lots-probe",
      type: "circle",
      source: SOURCE_IDS.lots,
      paint: { "circle-radius": 0, "circle-opacity": 0 },
    });
    this.map.on("render", () => this.updateClusters());
  }

  private syncSelection(): void {
    const polygon = this.selectedProperty?.polygon;
    this.setSourceData(
      SOURCE_IDS.selection,
      polygon
        ? featureCollection([
            {
              type: "Feature",
              properties: {},
              geometry: {
                type: "Polygon",
                coordinates: [[...polygon, polygon[0]].map(toLngLat)],
              },
            },
          ])
        : featureCollection([]),
    );
  }

  private setSourceData(id: string, data: FeatureCollection): void {
    if (!this.loaded) return;
    (this.map.getSource(id) as GeoJSONSource | undefined)?.setData(data);
  }

  private clearPropertyMarkers(): void {
    this.markers.forEach((marker) => marker.remove());
    this.markers.clear();
    this.clusterMarkers.forEach((marker) => marker.remove());
    this.clusterMarkers.clear();
    this.markersOnScreen.clear();
    this.peekedId = undefined;
  }

  private showLotLayout(points: Coordinate[]): void {
    if (points.length < 3 || !this.selectedProperty) return;
    points.forEach((point, index) => {
      const next = points[(index + 1) % points.length];
      const distance = geodesicDistance(point, next);
      const midpoint: Coordinate = [
        (point[0] + next[0]) / 2,
        (point[1] + next[1]) / 2,
      ];
      const angle = readableEdgeAngle(point, next);
      this.measurementMarkers.push(
        labelMarker(
          midpoint,
          formatDistance(distance),
          "measurement-edge",
          this.map,
          angle,
        ),
      );
      this.measurementMarkers.push(
        labelMarker(point, String(index + 1), "measurement-vertex", this.map),
      );
    });
  }

  private hint(message?: string): void {
    document.querySelector(".map-pin-hint")?.remove();
    if (!message) return;
    const hint = document.createElement("div");
    hint.className = "map-pin-hint";
    hint.textContent = message;
    document.body.append(hint);
  }
}

function satelliteStyle(): StyleSpecification {
  return {
    version: 8,
    sources: {
      // ArcGIS (Esri) imagery with a transparent road reference overlay.
      satellite: {
        type: "raster",
        tiles: [config.tileUrl],
        tileSize: 256,
        attribution: config.attribution,
        maxzoom: config.maxNativeZoom,
      },
      roads: {
        type: "raster",
        tiles: [config.roadsUrl],
        tileSize: 256,
        attribution: config.attribution,
        maxzoom: config.maxNativeZoom,
      },
      "google-hybrid": {
        type: "raster",
        tiles: ["https://mt0.google.com/vt/lyrs=y&hl=en&x={x}&y={y}&z={z}"],
        tileSize: 256,
        attribution: "Imagery &copy; Google",
      },
      osm: {
        type: "raster",
        tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
        tileSize: 256,
        // OSM serves tiles only to z19; cap the source so MapLibre overzooms
        // (upscales z19 tiles) instead of requesting missing z20–22 tiles.
        maxzoom: 19,
        attribution: "&copy; OpenStreetMap contributors",
      },
      // Shared elevation data for the 3D terrain toggle.
      terrainSource: {
        type: "raster-dem",
        tiles: ["https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"],
        encoding: "terrarium",
        tileSize: 256,
        maxzoom: 15,
        attribution: "Elevation &copy; Mapzen, Tilezen",
      },
    },
    layers: [
      // Basemaps: one visible at a time, toggled by BasemapControl. Keep these
      // first so the overlay layers (area, selection, routes) stay on top.
      { id: "satellite", type: "raster", source: "satellite", paint: { "raster-resampling": "linear", "raster-fade-duration": 0 } },
      { id: "google-hybrid", type: "raster", source: "google-hybrid", layout: { visibility: "none" } },
      { id: "osm", type: "raster", source: "osm", layout: { visibility: "none" } },
      // The Esri road labels sit on top of the imagery and only show with it.
      { id: "roads", type: "raster", source: "roads", paint: { "raster-resampling": "linear", "raster-fade-duration": 0 } },
    ],
  };
}

function geoJsonSource(): maplibregl.GeoJSONSourceSpecification {
  return { type: "geojson", data: featureCollection([]) };
}

function featureCollection(
  features: Feature[],
): FeatureCollection {
  return { type: "FeatureCollection", features };
}

function lotClusterMarker(count: number, minPrice: number, maxPrice: number): HTMLButtonElement {
  const hasRange = Number.isFinite(minPrice) && Number.isFinite(maxPrice);
  const rangeText = hasRange ? formatCompactPriceRange(minPrice, maxPrice) : "";
  const button = document.createElement("button");
  button.type = "button";
  button.className = "lot-cluster";
  button.setAttribute(
    "aria-label",
    `${count} lots here${rangeText ? `, ${rangeText}` : ""}. Zoom in to separate them.`,
  );

  const bubble = document.createElement("span");
  bubble.className = "lot-cluster-bubble";
  const size = count < 10 ? 50 : count < 50 ? 58 : 66;
  bubble.style.width = `${size}px`;
  bubble.style.height = `${size}px`;
  const value = document.createElement("span");
  value.className = "lot-cluster-count";
  value.textContent = String(count);
  const label = document.createElement("span");
  label.className = "lot-cluster-label";
  label.textContent = count === 1 ? "lot" : "lots";
  bubble.append(value, label);
  button.append(bubble);

  if (rangeText) {
    const range = document.createElement("span");
    range.className = "lot-cluster-range";
    range.textContent = rangeText;
    button.append(range);
  }
  return button;
}

function lotMarker(property: Property): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "lot-label";
  button.title = `${formatPrice(property)}, ${property.title}`;
  button.setAttribute(
    "aria-label",
    `Preview ${property.title}, ${formatPrice(property)}`,
  );
  const summary = document.createElement("span");
  summary.className = "lot-label-summary";
  const price = document.createElement("span");
  price.className = "lot-label-fact lot-label-price";
  price.textContent = formatCompactPrice(property);
  summary.append(price);
  button.append(summary);
  return button;
}

function lotPopup(property: Property): HTMLElement {
  const card = document.createElement("article");
  card.className = "lot-popup";

  // Always show a lot image. Fall back to the shared aerial plan when a listing
  // has no media of its own, so every popup reads as a card like the list view.
  const images = property.media?.images ?? [];
  const figure = document.createElement("div");
  figure.className = "lot-popup-media";
  const image = document.createElement("img");
  image.className = "lot-popup-image";
  image.src = images[0]?.url ?? "/images/sample-aerial-lot-plan.webp";
  image.alt = images[0]?.title ?? "";
  image.loading = "lazy";
  figure.append(image);
  card.append(figure);

  const body = document.createElement("div");
  body.className = "lot-popup-body";
  const title = document.createElement("h2");
  title.textContent = property.title;
  body.append(title);

  const price = document.createElement("strong");
  price.className = "lot-popup-price";
  price.append(phosphorIcon("tag"), spanText(formatPrice(property)));
  body.append(price);

  if (property.area) {
    const area = document.createElement("span");
    area.className = "lot-popup-area";
    area.append(phosphorIcon("ruler"), spanText(property.area));
    body.append(area);
  }
  card.append(body);
  return card;
}

function spanText(text: string): HTMLSpanElement {
  const span = document.createElement("span");
  span.textContent = text;
  return span;
}

function routePlaceSourceId(category: NearbyPlace["category"]): string {
  return `property-route-places-${category}`;
}

function nearbyClusterElement(
  category: NearbyPlace["category"],
  icon: string,
  count: number,
): HTMLButtonElement {
  const element = document.createElement("button");
  element.type = "button";
  element.className = `nearby-cluster nearby-cluster-${category}`;
  element.setAttribute("aria-label", `${count} ${category} places. Zoom in to separate them.`);
  const icons = document.createElement("span");
  icons.className = "nearby-cluster-icons";
  icons.setAttribute("aria-hidden", "true");
  const glyph = document.createElement("span");
  glyph.className = "nearby-cluster-icon";
  glyph.append(phosphorIcon(icon));
  icons.append(glyph);
  const total = document.createElement("span");
  total.className = "nearby-cluster-count";
  total.textContent = String(count);
  element.append(icons, total);
  return element;
}

/** Small hover card for a nearby place: category icon, name, then distance. */
function nearbyPopupContent(place: NearbyPlace, icon: string): HTMLElement {
  const card = document.createElement("div");
  card.className = `nearby-popup-card nearby-popup-card-${place.category}`;
  const glyph = document.createElement("span");
  glyph.className = "nearby-popup-icon";
  glyph.append(phosphorIcon(icon));
  const copy = document.createElement("span");
  const name = document.createElement("strong");
  name.className = "nearby-popup-name";
  name.textContent = place.name;
  const meta = document.createElement("span");
  meta.className = "nearby-popup-meta";
  meta.textContent = formatDistance(place.distanceM);
  copy.append(name, meta);
  card.append(glyph, copy);
  return card;
}

function labelMarker(
  point: Coordinate,
  label: string,
  variant: string,
  map: maplibregl.Map,
  rotation = 0,
): maplibregl.Marker {
  const element = document.createElement("div");
  element.className = `measurement-label ${variant}`;
  const span = document.createElement("span");
  span.textContent = label;
  if (rotation) span.style.transform = `rotate(${rotation}deg)`;
  element.append(span);
  return new maplibregl.Marker({ element, anchor: "center" })
    .setLngLat(toLngLat(point))
    .addTo(map);
}

function toLngLat(point: Coordinate): [number, number] {
  return [point[1], point[0]];
}

function coordinateBounds(points: Coordinate[]): LngLatBoundsLike {
  const bounds = new maplibregl.LngLatBounds();
  points.forEach((point) => bounds.extend(toLngLat(point)));
  return bounds;
}

function selectionPadding(): { top: number; right: number; bottom: number; left: number } {
  const panel = document.querySelector<HTMLElement>('#details-panel');
  const panelHeight = panel?.offsetHeight ?? 0;
  const mobileSheet = matchMedia('(max-width: 900px)').matches
    && !matchMedia('(max-height: 600px) and (orientation: landscape)').matches;
  if (mobileSheet) {
    return {
      top: 104,
      right: 28,
      bottom: Math.min(panelHeight + 36, Math.round(innerHeight * 0.72)),
      left: 28,
    };
  }
  // Center the lot in the full map viewport. Panels overlay the map, so the fit
  // uses symmetric padding and does not offset for panel width.
  return { top: 96, right: 48, bottom: 56, left: 48 };
}

function routePanelPadding(): { top: number; right: number; bottom: number; left: number } {
  const mobileSheet = matchMedia('(max-width: 900px)').matches
    && !matchMedia('(max-height: 600px) and (orientation: landscape)').matches;
  if (mobileSheet) {
    return { top: 92, right: 28, bottom: Math.round(innerHeight * 0.58), left: 28 };
  }
  return { top: 96, right: 420, bottom: 72, left: 540 };
}

function emptyPadding(): { top: number; right: number; bottom: number; left: number } {
  return { top: 0, right: 0, bottom: 0, left: 0 };
}

function readableEdgeAngle(a: Coordinate, b: Coordinate): number {
  let angle = (-Math.atan2(b[0] - a[0], b[1] - a[1]) * 180) / Math.PI;
  if (angle > 90) angle -= 180;
  if (angle < -90) angle += 180;
  return angle;
}

function geodesicDistance(a: Coordinate, b: Coordinate): number {
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const earthRadius = 6_371_008.8;
  const latitudeDelta = radians(b[0] - a[0]);
  const longitudeDelta = radians(b[1] - a[1]);
  const latitudeA = radians(a[0]);
  const latitudeB = radians(b[0]);
  const value =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(latitudeA) *
      Math.cos(latitudeB) *
      Math.sin(longitudeDelta / 2) ** 2;
  return earthRadius * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
}

function formatDistance(meters: number): string {
  return meters >= 1000
    ? `${(meters / 1000).toFixed(2)} km`
    : `${meters.toFixed(1)} m`;
}

/** Abortable delay used to poll the backend while it builds nearby places. */
function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const id = setTimeout(resolve, ms);
    signal.addEventListener(
      "abort",
      () => {
        clearTimeout(id);
        resolve();
      },
      { once: true },
    );
  });
}

function reducedMotion(): boolean {
  return matchMedia("(prefers-reduced-motion: reduce)").matches;
}
