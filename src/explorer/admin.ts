import { qs } from "@/explorer/dom";
import { boundaries } from "@/lib/geo/boundaries";
import { logActivity } from "@/lib/local-records";
import { getSession, isStaff, roleForPasscode, setSession } from "@/lib/session";
import { MapController } from "@/explorer/map-controller";
import { PropertyStore } from "@/lib/store";
import type {
  Coordinate,
  Dataset,
  Destination,
  DestinationType,
  ListingPurpose,
  ListingStatus,
  Property,
  PanoramaPoint,
  PropertyType,
  Route,
} from "@/lib/types";
import { phosphorIcon } from "@/explorer/dom";
import { parseImageUrls } from "@/lib/validation";

export class AdminConsole {
  private readonly panel = qs<HTMLElement>("#admin-panel");
  private readonly dialog = qs<HTMLElement>("#admin-dialog");
  private points: Coordinate[] = [];
  private panoramaPoints: PanoramaPoint[] = [];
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
    this.renderProperties(data);
    this.renderDestinations(data);
    this.renderRoutes(data);
    this.renderReports(data);
    this.fillSelects(data);
    this.fillUtilities(data.utilities);
  }
  private renderReports(data: Dataset): void {
    const reports = this.store.listReports();
    const feed = qs<HTMLElement>("#report-feed");
    if (reports.length === 0) {
      const empty = document.createElement("p");
      empty.className = "form-help";
      empty.textContent = "No reported listings. Flags raised by visitors will appear here for review.";
      feed.replaceChildren(empty);
      return;
    }
    feed.replaceChildren(
      ...reports.map((report) => {
        const property = data.properties.find((item) => item.id === report.propertyId);
        const label = report.title || property?.title || report.propertyId;
        const status = property ? property.status : "Listing removed";
        const when = new Date(report.createdAt).toLocaleString("en-PH");
        return feedItem(
          `${label} — ${report.reason}`,
          `${status} · reported ${when}`,
          async () => {
            await this.store.resolveReport(report.id);
            this.renderReports(this.store.snapshot());
          },
          "Mark reviewed",
        );
      }),
    );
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
              this.map.showDraft(this.points);
            }
          : null,
        active ? "Click the map to add boundary points" : undefined,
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
          terrain: text(form, "terrain"),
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
        this.panoramaPoints = [];
        this.renderPanoramaPoints();
        this.map.stopPanoramaEdit();
        pinButton.classList.remove("is-active");
        pinButton.textContent = "＋ Start pinning on map";
        this.map.clearDraft();
        this.changed();
      },
    );
    qs<HTMLFormElement>("#utilities-form").addEventListener(
      "submit",
      async (event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget as HTMLFormElement);
        const utilities: Record<string, string[]> = {};
        for (const [key, value] of form)
          utilities[key] = String(value)
            .split(",")
            .map((item) => item.trim())
            .filter(Boolean);
        await this.store.saveUtilities(utilities);
        this.changed();
      },
    );
    const locationForm = qs<HTMLFormElement>("#location-form");
    qs("#use-map-location").addEventListener("click", () =>
      this.map.setClickMode((point) => {
        const lat = locationForm.elements.namedItem("lat") as HTMLInputElement;
        const lng = locationForm.elements.namedItem("lng") as HTMLInputElement;
        lat.value = point[0].toFixed(6);
        lng.value = point[1].toFixed(6);
        this.map.showDraft([point]);
        this.map.setClickMode(null);
      }, "Click the map to choose a destination"),
    );
    locationForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      const form = new FormData(locationForm);
      const destination: Destination = {
        id: crypto.randomUUID(),
        name: text(form, "name"),
        type: text(form, "type") as DestinationType,
        coordinates: [Number(form.get("lat")), Number(form.get("lng"))],
      };
      await this.store.addDestination(destination);
      locationForm.reset();
      this.map.clearDraft();
      this.changed();
    });
    qs<HTMLFormElement>("#route-form").addEventListener(
      "submit",
      async (event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget as HTMLFormElement);
        const route: Route = {
          id: crypto.randomUUID(),
          propertyId: text(form, "propertyId"),
          destinationId: text(form, "destinationId"),
        };
        await this.store.addRoute(route);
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
          this.map.showDraft(this.points);
        }),
      ),
    );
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
  private renderProperties(data: Dataset): void {
    const session = getSession();
    // Clients see and manage only their own listings.
    const visible =
      session?.role === "client"
        ? data.properties.filter((item) => item.providerId === session.providerId)
        : data.properties;
    qs("#property-feed").replaceChildren(
      ...visible.map((item) =>
        feedItem(item.title, `${item.area} · ${item.status}`, async () => {
          await this.store.removeProperty(item.id);
          this.changed();
        }),
      ),
    );
  }
  private renderDestinations(data: Dataset): void {
    qs("#location-feed").replaceChildren(
      ...data.destinations.map((item) =>
        feedItem(
          item.name,
          `${item.type} · ${item.coordinates.map((value) => value.toFixed(4)).join(", ")}`,
          async () => {
            await this.store.removeDestination(item.id);
            this.changed();
          },
        ),
      ),
    );
  }
  private renderRoutes(data: Dataset): void {
    qs("#route-feed").replaceChildren(
      ...data.routes.map((route) =>
        feedItem(
          data.properties.find((item) => item.id === route.propertyId)?.title ||
            "Missing property",
          data.destinations.find((item) => item.id === route.destinationId)
            ?.name || "Missing destination",
          async () => {
            await this.store.removeRoute(route.id);
            this.changed();
          },
        ),
      ),
    );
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
    fillSelect(qs<HTMLSelectElement>("#route-property"), data.properties);
    fillSelect(qs<HTMLSelectElement>("#route-destination"), data.destinations);
  }
  private fillUtilities(utilities: Dataset["utilities"]): void {
    const form = qs<HTMLFormElement>("#utilities-form");
    Object.entries(utilities).forEach(([key, values]) => {
      const input = form.elements.namedItem(key) as HTMLInputElement | null;
      if (input) input.value = values.join(", ");
    });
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
    this.map.clearDraft();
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
function feedItem(
  title: string,
  detail: string,
  onDelete: () => void | Promise<void>,
  actionLabel = "Remove",
): HTMLElement {
  const item = document.createElement("article");
  item.className = "feed-item";
  const strong = document.createElement("strong");
  strong.textContent = title;
  const small = document.createElement("small");
  small.textContent = detail;
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = actionLabel;
  button.addEventListener("click", () => void onDelete());
  item.append(strong, small, button);
  return item;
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
