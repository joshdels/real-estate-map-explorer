import { qs } from "@/explorer/dom";
import { boundaries } from "@/lib/geo/boundaries";
import { polygonsOverlap } from "@/lib/geo/polygons";
import { logActivity } from "@/lib/local-records";
import { getSession, isStaff, roleForPasscode, setSession } from "@/lib/session";
import { MapController } from "@/explorer/map-controller";
import { PropertyStore } from "@/lib/store";
import type {
  Coordinate,
  Dataset,
  ListingPurpose,
  ListingStatus,
  Property,
  PanoramaPoint,
  PropertyType,
} from "@/lib/types";
import { phosphorIcon } from "@/explorer/dom";
import { parseImageUrls } from "@/lib/validation";
import {
  UTILITY_CATEGORIES,
  sortUtilities,
  utilityIcon,
  utilityValues,
} from "@/lib/utilities";

export class AdminConsole {
  onPropertyCreated?: (property: Property) => void;
  private readonly panel = qs<HTMLElement>("#admin-panel");
  private readonly dialog = qs<HTMLElement>("#admin-dialog");
  private points: Coordinate[] = [];
  private panoramaPoints: PanoramaPoint[] = [];
  private utilityCategories: string[] = [...UTILITY_CATEGORIES];
  private utilityDraft: Record<string, string[]> = {};
  private utilityCatalog: string[] = [];
  constructor(
    private readonly store: PropertyStore,
    private readonly map: MapController,
    private readonly onDataChange: (data: Dataset) => void,
    private readonly isAuthenticated: () => boolean = () => false,
  ) {
    this.bindAccess();
    this.bindTabs();
    this.bindForms();
    this.refresh();
  }
  requestAccess(): void {
    if (this.isAuthenticated() || getSession()) {
      this.openPanel();
      return;
    }
    this.dialog.hidden = false;
    qs<HTMLInputElement>("#admin-passcode").focus();
  }
  startNewProperty(): void {
    this.stopPinning();
    qs<HTMLFormElement>("#property-form").reset();
    qs<HTMLElement>("#property-form-status").textContent = "";
    this.points = [];
    this.panoramaPoints = [];
    this.renderPoints();
    this.renderPanoramaPoints();
    this.openPanel();
    qs<HTMLButtonElement>('[data-admin-tab="properties"]').click();
    this.map.showNeighborLots(this.store.snapshot().properties);
    const pinButton = qs<HTMLButtonElement>("#pin-boundary");
    if (!pinButton.classList.contains("is-active")) pinButton.click();
    qs<HTMLElement>("#property-form-status").textContent =
      "Click the map to place the first boundary point.";
  }
  close(): void {
    this.panel.classList.remove("is-open");
    this.panel.setAttribute("aria-hidden", "true");
    this.stopPinning();
    this.points = [];
    this.renderPoints();
    if (document.querySelector(".listing-workspace-shell")) {
      const session = getSession();
      window.location.href = session && isStaff(session) ? "/staff" : "/dashboard";
    }
  }
  refresh(): void {
    const data = this.store.snapshot();
    this.fillSelects(data);
    this.seedUtilities(data);
    this.renderUtilityFields();
  }

  private bindAccess(): void {
    qs("#cancel-admin").addEventListener("click", () => this.closeDialog());
    qs("#close-admin").addEventListener("click", () => this.close());
    qs<HTMLFormElement>("#admin-access-form").addEventListener(
      "submit",
      (event) => {
        event.preventDefault();
        const input = qs<HTMLInputElement>("#admin-passcode");
        const role = roleForPasscode(input.value);
        if (!role) {
          qs("#admin-access-error").textContent =
            "Incorrect local access passcode.";
          return;
        }
        setSession({
          role,
          name: role === "admin" ? "Local admin" : "Local staff",
        });
        this.refresh();
        input.value = "";
        qs("#admin-access-error").textContent = "";
        this.closeDialog();
        this.openPanel();
      },
    );
  }
  private openPanel(): void {
    this.panel.classList.add("is-open");
    this.panel.setAttribute("aria-hidden", "false");
    this.refresh();
  }
  private bindTabs(): void {
    document
      .querySelectorAll<HTMLElement>("[data-admin-tab]")
      .forEach((button) =>
        button.addEventListener("click", () => {
          document
            .querySelectorAll("[data-admin-tab]")
            .forEach((item) =>
              item.classList.toggle("is-active", item === button),
            );
          document
            .querySelectorAll<HTMLElement>("[data-admin-view]")
            .forEach((view) => {
              view.hidden = view.dataset.adminView !== button.dataset.adminTab;
            });
          this.stopPinning();
        }),
      );
  }
  private bindForms(): void {
    qs("#property-provider").addEventListener("change", () =>
      this.fillSelects(this.store.snapshot()),
    );
    const pinButton = qs<HTMLButtonElement>("#pin-boundary");
    qs<HTMLButtonElement>("#clear-boundary").addEventListener("click", () => {
      this.points = [];
      this.renderPoints();
      this.map.showDraft([]);
      qs<HTMLElement>("#property-form-status").textContent =
        "Boundary points cleared. Click the map to start again.";
    });
    qs<HTMLButtonElement>("#add-new-360-point").addEventListener("click", () => {
      this.panoramaPoints = this.readPanoramaPoints(false);
      this.map.startPanoramaEdit(this.panoramaPoints, (points) => {
        const entered = new Map(this.readPanoramaPoints(false).map((point) => [point.id, point]));
        this.panoramaPoints = points.map((point) => {
          const saved = entered.get(point.id);
          return saved ? { ...point, title: saved.title, url: saved.url } : point;
        });
        this.renderPanoramaPoints();
      });
    });
    pinButton.addEventListener("click", () => {
      const active = !pinButton.classList.contains("is-active");
      pinButton.classList.toggle("is-active", active);
      pinButton.replaceChildren(
        phosphorIcon(active ? "check" : "map-pin-plus"),
        document.createTextNode(active ? "Finish boundary" : "Start pinning on map"),
      );
      this.map.setClickMode(
        active
          ? (point) => {
              this.points.push(point);
              this.renderPoints();
              this.map.showDraft(this.points, this.overlappingLots().length > 0);
            }
          : null,
        active ? "Click the map to add boundary points. Points near an existing corner snap to it." : undefined,
        active,
      );
    });
    qs<HTMLFormElement>("#property-form").addEventListener(
      "submit",
      async (event) => {
        event.preventDefault();
        if (this.points.length < 3) {
          window.alert("Add at least three finite boundary points on the map.");
          return;
        }
        const overlaps = this.overlappingLots();
        if (overlaps.length) {
          qs<HTMLElement>("#boundary-overlap-status").textContent =
            `Boundary overlaps ${overlaps.map((item) => item.title).join(", ")}. Move the points before saving.`;
          return;
        }
        const formElement = event.currentTarget as HTMLFormElement;
        const form = new FormData(formElement);
        const status = qs<HTMLElement>("#property-form-status");
        const session = getSession();
        const center = centroid(this.points);
        status.textContent = "Finding the official area for these pins…";
        // The listing is still saved if the boundary files cannot be reached.
        const adminArea = await boundaries.locate(center).catch(() => undefined);
        const property: Property = {
          id: crypto.randomUUID(),
          title: text(form, "title"),
          address: text(form, "address"),
          coordinates: center,
          polygon: [...this.points],
          area: text(form, "area"),
          price: Number(form.get("price")),
          measurements: text(form, "measurements"),
          landUse: text(form, "landUse"),
          roadAccess: text(form, "roadAccess"),
          status: text(form, "status") as ListingStatus,
          description: text(form, "description"),
          utilities: this.propertyUtilities(),
          media: {
            panoramaPoints: this.readPanoramaPoints(),
            aerialVideoUrl: text(form, "aerialVideoUrl"),
            walkthroughVideoUrl: text(form, "walkthroughVideoUrl"),
            images: parseImageUrls(form.get("images")),
          },
          purpose: text(form, "purpose") as ListingPurpose,
          propertyType: text(form, "propertyType") as PropertyType,
          providerId: text(form, "providerId") || undefined,
          groupId: text(form, "groupId") || undefined,
          createdAt: new Date().toISOString(),
          review: "pending",
          assistedBy: isStaff(session) ? session?.name : undefined,
          adminArea,
        };
        await this.store.addProperty(property);
        if (session)
          logActivity(session.name, session.role, `Created listing “${property.title}”`);
        status.textContent = adminArea
          ? `Listing published as unverified in ${[adminArea.city, adminArea.province].filter(Boolean).join(", ")}${adminArea.approximate ? " (nearest area)" : ""}.`
          : "Listing published as unverified. The pins are outside the Philippine boundary data, so it will not appear in area searches.";
        formElement.reset();
        this.points = [];
        this.renderPoints();
        this.panoramaPoints = [];
        this.renderPanoramaPoints();
        this.map.stopPanoramaEdit();
        pinButton.classList.remove("is-active");
        pinButton.textContent = "＋ Start pinning on map";
        this.map.clearDraft();
        this.changed();
        if (location.pathname === "/") {
          this.close();
          this.onPropertyCreated?.(property);
        }
      },
    );
    qs<HTMLFormElement>("#utilities-form").addEventListener(
      "submit",
      async (event) => {
        event.preventDefault();
        const utilities: Record<string, string[]> = {};
        for (const category of this.utilityCategories)
          utilities[category] = sortUtilities(this.utilityDraft[category] ?? []);
        await this.store.saveUtilities(utilities);
        this.changed();
      },
    );
  }
  private renderPoints(): void {
    qs("#boundary-points").replaceChildren(
      ...this.points.map((point, index) =>
        feedPoint(point, index, () => {
          this.points.splice(index, 1);
          this.renderPoints();
          this.map.showDraft(this.points, this.overlappingLots().length > 0);
        }),
      ),
    );
    qs<HTMLButtonElement>("#clear-boundary").hidden = this.points.length === 0;
    const overlaps = this.overlappingLots();
    const status = qs<HTMLElement>("#boundary-overlap-status");
    status.classList.toggle("has-overlap", overlaps.length > 0);
    status.textContent = this.points.length < 3
      ? `${this.points.length} of 3 minimum points placed.`
      : overlaps.length
        ? `Overlap found with ${overlaps.map((item) => item.title).join(", ")}. Move or remove points.`
        : "Boundary is clear of neighboring lots.";
  }
  private overlappingLots(): Property[] {
    if (this.points.length < 3) return [];
    return this.store.snapshot().properties.filter((item) => polygonsOverlap(this.points, item.polygon));
  }
  private renderPanoramaPoints(): void {
    const list = qs<HTMLElement>("#new-360-list");
    list.replaceChildren(...this.panoramaPoints.map((point, index) => {
      const row = document.createElement("div");
      row.className = "panorama-edit-row";
      row.dataset.panoramaId = point.id;
      const titleLabel = document.createElement("label");
      titleLabel.textContent = `360 view ${index + 1} title`;
      const title = document.createElement("input");
      title.value = point.title;
      title.placeholder = "Front gate";
      title.dataset.panoramaTitle = point.id;
      titleLabel.append(title);
      const urlLabel = document.createElement("label");
      urlLabel.textContent = "Embedded 360 link";
      const url = document.createElement("input");
      url.type = "url";
      url.value = point.url;
      url.placeholder = "https://...";
      url.dataset.panoramaUrl = point.id;
      urlLabel.append(url);
      const coordinates = document.createElement("p");
      coordinates.className = "panorama-edit-coordinates";
      coordinates.textContent = `${point.coordinates[0].toFixed(6)}, ${point.coordinates[1].toFixed(6)}`;
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "panorama-edit-remove";
      remove.textContent = "Remove";
      remove.onclick = () => {
        this.panoramaPoints = this.readPanoramaPoints(false).filter((item) => item.id !== point.id);
        this.renderPanoramaPoints();
        this.map.startPanoramaEdit(this.panoramaPoints, (points) => {
          this.panoramaPoints = points;
          this.renderPanoramaPoints();
        });
      };
      row.append(titleLabel, urlLabel, coordinates, remove);
      return row;
    }));
  }
  private readPanoramaPoints(onlyComplete = true): PanoramaPoint[] {
    return this.panoramaPoints.flatMap((point, index) => {
      const title = document.querySelector<HTMLInputElement>(`[data-panorama-title="${CSS.escape(point.id)}"]`)?.value.trim() || `360 view ${index + 1}`;
      const url = document.querySelector<HTMLInputElement>(`[data-panorama-url="${CSS.escape(point.id)}"]`)?.value.trim() || "";
      return !onlyComplete || url ? [{ ...point, title, url }] : [];
    });
  }
  private fillSelects(data: Dataset): void {
    const session = getSession();
    const providerSelect = qs<HTMLSelectElement>("#property-provider");
    fillSelect(
      providerSelect,
      session?.role === "client"
        ? data.providers.filter((item) => item.id === session.providerId)
        : [{ id: "", name: "No provider assigned" }, ...data.providers],
    );
    const groupSelect = qs<HTMLSelectElement>("#property-group");
    fillSelect(groupSelect, [
      { id: "", name: "No group" },
      ...data.groups.filter((item) => item.providerId === providerSelect.value),
    ]);
  }
  // Load saved utilities into the editable draft, keeping the known categories
  // first and any extra saved categories after them.
  private seedUtilities(data: Dataset): void {
    const saved = data.utilities ?? {};
    const extra = Object.keys(saved).filter(
      (key) => !UTILITY_CATEGORIES.includes(key as (typeof UTILITY_CATEGORIES)[number]),
    );
    this.utilityCategories = [...UTILITY_CATEGORIES, ...extra];
    this.utilityDraft = {};
    for (const category of this.utilityCategories)
      this.utilityDraft[category] = utilityValues(saved[category]);
    // The suggestion catalog is every value ever saved across categories, so a
    // utility typed once (PLDT, a water district) is reused the next time.
    this.utilityCatalog = sortUtilities(
      Object.values(saved).flatMap((value) => utilityValues(value)),
    );
  }
  private addUtility(category: string, raw: string): void {
    const value = raw.trim();
    if (!value) return;
    this.utilityDraft[category] = sortUtilities([
      ...(this.utilityDraft[category] ?? []),
      value,
    ]);
    this.utilityCatalog = sortUtilities([...this.utilityCatalog, value]);
    this.renderUtilityFields(category);
  }
  private removeUtility(category: string, value: string): void {
    this.utilityDraft[category] = (this.utilityDraft[category] ?? []).filter(
      (item) => item !== value,
    );
    this.renderUtilityFields();
  }
  private renderUtilityFields(focusCategory?: string): void {
    const suggestions = qs<HTMLDataListElement>("#utility-suggestions");
    suggestions.replaceChildren(
      ...this.utilityCatalog.map((value) => {
        const option = document.createElement("option");
        option.value = value;
        return option;
      }),
    );
    const container = qs<HTMLElement>("#utility-fields");
    container.replaceChildren(
      ...this.utilityCategories.map((category) => {
        const field = document.createElement("div");
        field.className = "utility-field";
        const heading = document.createElement("div");
        heading.className = "utility-field-head";
        heading.append(phosphorIcon(utilityIcon(category)));
        const name = document.createElement("span");
        name.textContent = category;
        heading.append(name);
        const chips = document.createElement("div");
        chips.className = "utility-chips";
        const values = this.utilityDraft[category] ?? [];
        if (values.length === 0) {
          const empty = document.createElement("p");
          empty.className = "utility-empty";
          empty.textContent = "No options yet.";
          chips.append(empty);
        } else {
          chips.append(
            ...values.map((value) => {
              const chip = document.createElement("span");
              chip.className = "utility-chip";
              const label = document.createElement("span");
              label.textContent = value;
              const remove = document.createElement("button");
              remove.type = "button";
              remove.className = "utility-chip-remove";
              remove.setAttribute("aria-label", `Remove ${value} from ${category}`);
              remove.append(phosphorIcon("x"));
              remove.onclick = () => this.removeUtility(category, value);
              chip.append(label, remove);
              return chip;
            }),
          );
        }
        const addRow = document.createElement("div");
        addRow.className = "utility-add";
        const input = document.createElement("input");
        input.type = "text";
        input.setAttribute("list", "utility-suggestions");
        input.placeholder = `Add ${category.toLowerCase()} option`;
        input.dataset.utilityInput = category;
        input.addEventListener("keydown", (event) => {
          if (event.key !== "Enter") return;
          event.preventDefault();
          this.addUtility(category, input.value);
        });
        const add = document.createElement("button");
        add.type = "button";
        add.className = "utility-add-button";
        add.append(phosphorIcon("plus"));
        add.append(document.createTextNode(" Add"));
        add.onclick = () => this.addUtility(category, input.value);
        addRow.append(input, add);
        field.append(heading, chips, addRow);
        return field;
      }),
    );
    if (focusCategory) {
      const input = container.querySelector<HTMLInputElement>(
        `[data-utility-input="${CSS.escape(focusCategory)}"]`,
      );
      input?.focus();
    }
  }
  private propertyUtilities(): Record<string, string> {
    return Object.fromEntries(
      Object.entries(this.store.snapshot().utilities).map(([key, values]) => [
        key,
        values.join(", "),
      ]),
    );
  }
  private changed(): void {
    this.refresh();
    this.onDataChange(this.store.snapshot());
  }
  private closeDialog(): void {
    this.dialog.hidden = true;
  }
  private stopPinning(): void {
    const button = qs<HTMLButtonElement>("#pin-boundary");
    button.classList.remove("is-active");
    button.textContent = "＋ Start pinning on map";
    this.map.setClickMode(null);
    this.map.clearDraft();
    this.map.hideNeighborLots();
    this.map.stopPanoramaEdit();
  }
}

function text(form: FormData, key: string): string {
  return String(form.get(key) ?? "").trim();
}
function centroid(points: Coordinate[]): Coordinate {
  return [
    points.reduce((sum, point) => sum + point[0], 0) / points.length,
    points.reduce((sum, point) => sum + point[1], 0) / points.length,
  ];
}
function fillSelect(
  select: HTMLSelectElement,
  items: Array<{ id: string; title?: string; name?: string }>,
): void {
  const current = select.value;
  select.replaceChildren(
    ...items.map((item) => {
      const option = document.createElement("option");
      option.value = item.id;
      option.textContent = item.title ?? item.name ?? item.id;
      return option;
    }),
  );
  if ([...select.options].some((option) => option.value === current))
    select.value = current;
}
function feedPoint(
  point: Coordinate,
  index: number,
  onDelete: () => void,
): HTMLElement {
  const row = document.createElement("div");
  row.className = "point-row";
  const number = document.createElement("b");
  number.textContent = String(index + 1);
  const label = document.createElement("span");
  label.textContent = `${point[0].toFixed(6)}, ${point[1].toFixed(6)}`;
  const button = document.createElement("button");
  button.className = "mini-delete";
  button.type = "button";
  button.append(phosphorIcon("x"));
  button.setAttribute("aria-label", `Remove boundary point ${index + 1}`);
  button.addEventListener("click", onDelete);
  row.append(number, label, button);
  return row;
}
