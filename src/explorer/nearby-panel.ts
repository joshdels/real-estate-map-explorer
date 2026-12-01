import { phosphorIcon, qs } from "@/explorer/dom";
import { formatDistance, NEARBY_CATEGORIES, type NearbyPlace, type NearbyResult } from "@/lib/nearby";

const CATEGORY_LABEL = new Map(NEARBY_CATEGORIES.map((item) => [item.category, item.label]));

export class NearbyPanel {
  onClose: () => void = () => undefined;
  private readonly panel = qs<HTMLElement>("#nearby-map-panel");
  private readonly title = qs<HTMLElement>("#nearby-map-title");
  private readonly status = qs<HTMLElement>("#nearby-map-status");
  private readonly list = qs<HTMLElement>("#nearby-map-list");
  private places: NearbyPlace[] = [];
  private source: NearbyResult["source"] = "osm";
  private onSelect: (place: NearbyPlace) => void = () => undefined;

  constructor() {
    qs<HTMLButtonElement>("#nearby-map-close").addEventListener("click", () => {
      this.close();
      this.onClose();
    });
  }

  loading(lotTitle: string): void {
    this.title.textContent = "Nearby routes";
    this.status.textContent = `Finding places near ${lotTitle} from OpenStreetMap…`;
    this.list.replaceChildren();
    this.panel.classList.add("is-loading");
    this.panel.classList.remove("has-results");
    this.panel.classList.add("is-open");
    this.panel.setAttribute("aria-hidden", "false");
  }

  show(result: NearbyResult, onSelect: (place: NearbyPlace) => void): void {
    this.places = result.places;
    this.source = result.source;
    this.onSelect = onSelect;
    this.panel.classList.remove("is-loading");
    this.panel.classList.add("has-results");
    this.status.textContent = result.source === "osm"
      ? "OpenStreetMap places. Distances and lines are straight-line estimates."
      : "OpenStreetMap is unavailable. These are illustrative sample places, not verified amenities.";
    this.list.replaceChildren(...result.places.map((place) => this.placeButton(place)));
  }

  select(place: NearbyPlace): void {
    this.panel.classList.add("is-open");
    this.panel.setAttribute("aria-hidden", "false");
    this.list.querySelectorAll<HTMLButtonElement>("button").forEach((button) => {
      const active = button.dataset.placeId === place.id;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-current", active ? "true" : "false");
    });
    this.status.textContent = `${place.name}. ${place.subtype}, ${formatDistance(place.distanceM)} from the lot.${this.source === "osm" ? " OpenStreetMap data." : " Illustrative sample only."}`;
  }

  close(): void {
    this.panel.classList.remove("is-open");
    this.panel.classList.remove("is-loading", "has-results");
    this.panel.setAttribute("aria-hidden", "true");
  }

  private placeButton(place: NearbyPlace): HTMLButtonElement {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `nearby-map-item nearby-map-item-${place.category}`;
    button.dataset.placeId = place.id;
    const meta = NEARBY_CATEGORIES.find((item) => item.category === place.category);
    button.append(phosphorIcon(meta?.icon ?? "map-pin"));
    const copy = document.createElement("span");
    const name = document.createElement("strong");
    name.textContent = place.name;
    const details = document.createElement("small");
    details.textContent = `${CATEGORY_LABEL.get(place.category) ?? place.subtype} · ${formatDistance(place.distanceM)}`;
    copy.append(name, details);
    button.append(copy);
    button.addEventListener("click", () => {
      this.select(place);
      this.onSelect(place);
    });
    return button;
  }
}
