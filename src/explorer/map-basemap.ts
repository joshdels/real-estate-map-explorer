import type { IControl, Map as MapLibreMap } from "maplibre-gl";
import { phosphorIcon } from "@/explorer/dom";

interface Basemap {
  label: string;
  /** Raster layers shown together for this basemap (imagery plus any overlay). */
  layerIds: string[];
}

const BASEMAPS: Record<string, Basemap> = {
  arcgis: { label: "ArcGIS Imagery", layerIds: ["satellite", "roads"] },
  google: { label: "Google Hybrid", layerIds: ["google-hybrid"] },
  osm: { label: "OpenStreetMap", layerIds: ["osm"] },
};
const DEFAULT_BASEMAP = "arcgis";
const STORAGE_KEY = "sps-basemap";

/** Bottom-right control to switch the base imagery, matching the central map UI. */
export class BasemapControl implements IControl {
  private map?: MapLibreMap;
  private container?: HTMLDivElement;
  private menu?: HTMLDivElement;
  private toggle?: HTMLButtonElement;
  private label?: HTMLSpanElement;
  private current = DEFAULT_BASEMAP;

  onAdd(map: MapLibreMap): HTMLElement {
    this.map = map;
    const container = document.createElement("div");
    container.className = "maplibregl-ctrl basemap-switcher";
    this.container = container;

    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "basemap-switcher-toggle";
    toggle.setAttribute("aria-haspopup", "true");
    toggle.setAttribute("aria-expanded", "false");
    toggle.append(phosphorIcon("stack-simple"));
    const label = document.createElement("span");
    label.className = "basemap-switcher-label";
    toggle.append(label);
    this.toggle = toggle;
    this.label = label;

    const menu = document.createElement("div");
    menu.className = "basemap-switcher-menu";
    menu.setAttribute("role", "menu");
    menu.hidden = true;
    this.menu = menu;

    for (const [key, basemap] of Object.entries(BASEMAPS)) {
      const option = document.createElement("button");
      option.type = "button";
      option.className = "basemap-switcher-option";
      option.dataset.basemap = key;
      option.setAttribute("role", "menuitemradio");
      option.textContent = basemap.label;
      option.addEventListener("click", () => {
        this.setBasemap(key);
        this.close();
      });
      menu.append(option);
    }

    toggle.addEventListener("click", () => {
      if (menu.hidden) this.open();
      else this.close();
    });
    // Close when focus or a pointer leaves the control.
    document.addEventListener("pointerdown", this.onDocPointer);
    document.addEventListener("keydown", this.onKey);

    container.append(toggle, menu);

    const saved = this.readSaved();
    const initial = saved && BASEMAPS[saved] ? saved : DEFAULT_BASEMAP;
    if (map.isStyleLoaded()) this.setBasemap(initial);
    else map.once("style.load", () => this.setBasemap(initial));
    return container;
  }

  onRemove(): void {
    document.removeEventListener("pointerdown", this.onDocPointer);
    document.removeEventListener("keydown", this.onKey);
    this.container?.parentNode?.removeChild(this.container);
    this.map = undefined;
  }

  private open(): void {
    if (!this.menu || !this.toggle) return;
    this.menu.hidden = false;
    this.toggle.setAttribute("aria-expanded", "true");
  }

  private close(): void {
    if (!this.menu || !this.toggle) return;
    this.menu.hidden = true;
    this.toggle.setAttribute("aria-expanded", "false");
  }

  private readonly onDocPointer = (event: PointerEvent) => {
    if (this.container && !this.container.contains(event.target as Node)) this.close();
  };

  private readonly onKey = (event: KeyboardEvent) => {
    if (event.key === "Escape") this.close();
  };

  private setBasemap(key: string): void {
    const map = this.map;
    const selected = BASEMAPS[key];
    if (!map || !selected) return;
    this.current = key;
    this.writeSaved(key);
    // Hide every basemap layer, then show the chosen one's layers.
    for (const basemap of Object.values(BASEMAPS))
      for (const layerId of basemap.layerIds)
        if (map.getLayer(layerId)) map.setLayoutProperty(layerId, "visibility", "none");
    for (const layerId of selected.layerIds)
      if (map.getLayer(layerId)) map.setLayoutProperty(layerId, "visibility", "visible");
    if (this.label) this.label.textContent = selected.label;
    this.menu?.querySelectorAll<HTMLButtonElement>(".basemap-switcher-option").forEach((option) => {
      const active = option.dataset.basemap === key;
      option.classList.toggle("is-active", active);
      option.setAttribute("aria-checked", String(active));
    });
  }

  private readSaved(): string | null {
    try {
      return localStorage.getItem(STORAGE_KEY);
    } catch {
      return null;
    }
  }

  private writeSaved(key: string): void {
    try {
      localStorage.setItem(STORAGE_KEY, key);
    } catch {
      // Private mode or blocked storage: the choice just will not persist.
    }
  }
}

/** Bottom-right 3D terrain toggle. Tilts the camera and raises the DEM. */
export class TerrainControl implements IControl {
  private map?: MapLibreMap;
  private container?: HTMLDivElement;
  private button?: HTMLButtonElement;
  private on = false;

  onAdd(map: MapLibreMap): HTMLElement {
    this.map = map;
    const container = document.createElement("div");
    container.className = "maplibregl-ctrl maplibregl-ctrl-group basemap-3d";
    const button = document.createElement("button");
    button.type = "button";
    button.className = "basemap-3d-button";
    button.title = "Toggle 3D terrain";
    button.setAttribute("aria-pressed", "false");
    button.textContent = "3D";
    button.addEventListener("click", () => this.toggle());
    container.append(button);
    this.container = container;
    this.button = button;
    return container;
  }

  onRemove(): void {
    this.container?.parentNode?.removeChild(this.container);
    this.map = undefined;
  }

  private toggle(): void {
    const map = this.map;
    const button = this.button;
    if (!map || !button) return;
    this.on = !this.on;
    if (this.on) {
      map.setTerrain({ source: "terrainSource", exaggeration: 1.4 });
      map.easeTo({ pitch: 62, duration: 900 });
      button.textContent = "2D";
      button.title = "Turn off 3D terrain";
      button.setAttribute("aria-pressed", "true");
      button.classList.add("is-active");
    } else {
      map.setTerrain(null);
      map.easeTo({ pitch: 0, bearing: 0, duration: 900 });
      button.textContent = "3D";
      button.title = "Toggle 3D terrain";
      button.setAttribute("aria-pressed", "false");
      button.classList.remove("is-active");
    }
  }
}
