import { phosphorIcon, qs } from "@/explorer/dom";
import { formatDistance, NEARBY_CATEGORIES, toggleNearbyCategory, type NearbyCategory, type NearbyCategoryMeta, type NearbyPlace, type NearbyResult } from "@/lib/nearby";

export class NearbyPanel {
  onClose: () => void = () => undefined;
  onFilter: (categories: readonly NearbyCategory[]) => void = () => undefined;
  private readonly panel = qs<HTMLElement>("#nearby-map-panel");
  private readonly title = qs<HTMLElement>("#nearby-map-title");
  private readonly status = qs<HTMLElement>("#nearby-map-status");
  private readonly filters = qs<HTMLElement>("#nearby-map-filters");
  private readonly list = qs<HTMLElement>("#nearby-map-list");
  private places: NearbyPlace[] = [];
  private activeCategories: NearbyCategory[] = [];
  private onSelect: (place: NearbyPlace) => void = () => undefined;

  constructor() {
    qs<HTMLButtonElement>("#nearby-map-close").addEventListener("click", () => {
      this.close();
      this.onClose();
    });
  }

  loading(lotTitle: string): void {
    this.title.textContent = "Nearby routes";
    this.status.hidden = false;
    this.status.textContent = `Finding places near ${lotTitle} from OpenStreetMap…`;
    this.list.replaceChildren();
    this.filters.replaceChildren();
    this.activeCategories = [];
    this.panel.classList.add("is-loading");
    this.panel.classList.remove("has-results");
    this.panel.classList.add("is-open");
    this.panel.setAttribute("aria-hidden", "false");
  }

  show(result: NearbyResult, onSelect: (place: NearbyPlace) => void): void {
    this.places = result.places;
    this.onSelect = onSelect;
    this.panel.classList.remove("is-loading");
    this.panel.classList.add("has-results");
    if (!result.places.length) {
      this.status.hidden = false;
      this.status.textContent = result.source === "error"
        ? "OpenStreetMap could not be reached. Press Routes to try again."
        : result.source === "pending"
          ? "Nearby places are still loading. Press Routes to check again."
          : "No mapped nearby places were found within 1.5 km. Press Routes to refresh.";
      this.list.replaceChildren();
      this.filters.replaceChildren();
      return;
    }
    // Hide the status on results; the chips and list speak for themselves and
    // the OpenStreetMap credit stays at the foot of the panel.
    this.status.hidden = true;
    this.status.textContent = "";
    this.activeCategories = [];
    this.renderFilters();
    this.renderList();
    this.onFilter([]);
  }

  /** Builds the top chip row (All + each category with a count). */
  private renderFilters(): void {
    const chips: HTMLButtonElement[] = [this.chip("All", null, this.places.length)];
    for (const meta of NEARBY_CATEGORIES) {
      const count = this.places.filter((place) => place.category === meta.category).length;
      if (count > 0) chips.push(this.chip(compactFilterLabel(meta), meta.category, count, meta.icon));
    }
    this.filters.replaceChildren(...chips);
  }

  private chip(label: string, category: NearbyCategory | null, count: number, icon?: string): HTMLButtonElement {
    const button = document.createElement("button");
    button.type = "button";
    button.className = category ? `detail-nearby-chip detail-nearby-chip-${category}` : "detail-nearby-chip";
    button.dataset.category = category ?? "";
    button.setAttribute("aria-pressed", category
      ? String(this.activeCategories.includes(category))
      : String(this.activeCategories.length === 0));
    if (icon) button.append(phosphorIcon(icon));
    button.append(document.createTextNode(label));
    const badge = document.createElement("span");
    badge.className = "detail-nearby-chip-count";
    badge.textContent = String(count);
    button.append(badge);
    button.addEventListener("click", () => {
      this.activeCategories = category
        ? toggleNearbyCategory(this.activeCategories, category)
        : [];
      this.filters.querySelectorAll<HTMLButtonElement>("button").forEach((item) => {
        item.setAttribute("aria-pressed", item.dataset.category
          ? String(this.activeCategories.includes(item.dataset.category as NearbyCategory))
          : String(this.activeCategories.length === 0));
      });
      this.renderList();
      this.onFilter(this.activeCategories);
    });
    return button;
  }

  /** Renders the grouped list, filtered to the active category when set. */
  private renderList(): void {
    const sections = NEARBY_CATEGORIES.map((meta) => ({
      meta,
      items: this.places.filter((place) => place.category === meta.category),
    })).filter((group) => group.items.length > 0
      && (this.activeCategories.length === 0 || this.activeCategories.includes(group.meta.category)));
    this.list.replaceChildren(...sections.map((group) => this.groupSection(group.meta, group.items)));
  }

  select(place: NearbyPlace): void {
    this.panel.classList.add("is-open");
    this.panel.setAttribute("aria-hidden", "false");
    this.list.querySelectorAll<HTMLButtonElement>("button").forEach((button) => {
      const active = button.dataset.placeId === place.id;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-current", active ? "true" : "false");
    });
  }

  close(): void {
    this.panel.classList.remove("is-open");
    this.panel.classList.remove("is-loading", "has-results");
    this.panel.setAttribute("aria-hidden", "true");
  }

  private groupSection(meta: NearbyCategoryMeta, items: NearbyPlace[]): HTMLElement {
    const section = document.createElement("section");
    section.className = `detail-nearby-group detail-nearby-group-${meta.category}`;
    section.setAttribute("aria-label", meta.label);

    const head = document.createElement("h3");
    head.className = "detail-nearby-group-head";
    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "nearby-group-toggle";
    toggle.setAttribute("aria-expanded", "true");
    const icon = document.createElement("span");
    icon.className = "detail-nearby-group-icon";
    icon.append(phosphorIcon(meta.icon));
    const count = document.createElement("span");
    count.className = "detail-nearby-group-count";
    count.textContent = `${items.length} nearby`;
    const label = document.createElement("span");
    label.textContent = meta.label;
    const chevron = phosphorIcon("caret-down", "nearby-group-chevron");
    toggle.append(icon, label, count, chevron);
    head.append(toggle);

    const list = document.createElement("div");
    list.className = "detail-nearby-group-list";
    list.append(...items.map((place) => this.placeRow(place)));
    toggle.addEventListener("click", () => {
      const expanded = toggle.getAttribute("aria-expanded") === "true";
      toggle.setAttribute("aria-expanded", String(!expanded));
      list.hidden = expanded;
    });

    section.append(head, list);
    return section;
  }

  private placeRow(place: NearbyPlace): HTMLButtonElement {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "detail-nearby-row";
    button.dataset.placeId = place.id;
    const name = document.createElement("span");
    name.className = "detail-nearby-row-name";
    name.textContent = place.name;
    const meta = document.createElement("span");
    meta.className = "detail-nearby-row-meta";
    meta.textContent = `${formatDistance(place.distanceM)} · ${place.subtype}`;
    button.append(name, meta);
    button.addEventListener("click", () => {
      this.select(place);
      this.onSelect(place);
    });
    return button;
  }
}

function compactFilterLabel(meta: NearbyCategoryMeta): string {
  if (meta.category === "dining") return "Food";
  if (meta.category === "health") return "Health";
  return meta.label;
}
