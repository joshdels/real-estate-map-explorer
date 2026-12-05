import { AdminConsole } from "@/explorer/admin";
import { AuthController } from "@/explorer/auth";
import { DetailsPanel } from "@/explorer/details";
import { phosphorIcon, qs } from "@/explorer/dom";
import { MapController } from "@/explorer/map-controller";
import { MediaViewer } from "@/explorer/media-viewer";
import { NearbyPanel } from "@/explorer/nearby-panel";
import { createRepository } from "@/lib/repositories/factory";
import { PropertyStore } from "@/lib/store";
import { can, getSession } from "@/lib/session";
import { logActivity } from "@/lib/local-records";
import type { Feature } from "geojson";
import { boundaries, featureBounds, type BoundaryIndex } from "@/lib/geo/boundaries";
import {
  areaLabel,
  filterListings,
  formatPrice,
  listingsInBounds,
  providerRatings,
  publicListings,
  isPublic,
  type ListingCriteria,
  type ListingSort,
  type ProviderRating,
} from "@/lib/listings";
import { REPORT_REASONS } from "@/lib/local-records";
import { shareListing } from "@/lib/share";
import type { Agent, Dataset, Property, Provider } from "@/lib/types";
import { isProductionMode } from "@/lib/runtime-mode";

let initialization: Promise<void> | undefined;

export function initializeApp(): Promise<void> {
  initialization ??= start().catch((error: unknown) => {
    console.error(error);
    finishLoading();
    const status = qs<HTMLElement>("#app-status");
    status.hidden = false;
    status.textContent =
      isProductionMode
        ? "Listings are unavailable right now. Please try again later."
        : "The application could not start. Check the console and the validated fallback dataset.";
    throw error;
  });
  return initialization;
}

async function start(): Promise<void> {
  const repositoryResult = await createRepository();
  const auth = new AuthController();
  await auth.initialize();
  const store = new PropertyStore(repositoryResult.repository);
  await store.initialize();
  if (repositoryResult.message) console.info(repositoryResult.message);
  // The listing workspace is for adding lot details, so keep the public land
  // specialist card off that surface.
  const inWorkspace =
    new URLSearchParams(location.search).has("workspace") ||
    location.pathname === "/list-property";
  if (!inWorkspace) renderAgent(store.snapshot().agent);
  const details = new DetailsPanel();
  const media = new MediaViewer();
  const nearby = new NearbyPanel();
  const listingPortal: {
    current?: ReturnType<typeof setupListingPortal>;
  } = {};
  const map = new MapController();
  nearby.onFilter = (category) => map.filterRoutes(category);
  nearby.onClose = () => {
    map.hideRoutes();
    const routeButton = document.querySelector<HTMLButtonElement>(".feature-route");
    routeButton?.classList.remove("is-active");
    routeButton?.setAttribute("aria-pressed", "false");
  };
  const admin = new AdminConsole(
    store,
    map,
    (data) => {
      details.close();
      // The portal re-renders both the list and the matching map markers.
      listingPortal.current?.render(data);
    },
    () => auth.isAuthenticated(),
  );
  qs<HTMLButtonElement>("#map-new-property").addEventListener("click", () => {
    details.close();
    map.clearSelection();
    map.hideRoutes();
    map.hidePanoramas();
    nearby.close();
    admin.startNewProperty();
  });
  listingPortal.current = setupListingPortal(
    map,
    store.snapshot(),
    (property, reason) =>
      void store.reportListing(property.id, reason, property.title),
  );
  const openDetails = (property: Property) => {
    nearby.close();
    // The info box covers the map, so hide the New property button behind it.
    qs<HTMLButtonElement>("#map-new-property").hidden = true;
    listingPortal.current?.select(property.id);
    details.open(
      property,
      true,
      async () => {
        nearby.loading(property.title);
        const active = await map.toggleRoutes(
          property,
          (result) => nearby.show(result, (place) => map.focusNearby(place)),
          (place) => nearby.select(place),
        );
        if (!active) nearby.close();
        return active;
      },
      () => map.toggleMeasurements(property),
      () => map.togglePanoramas(property, (title, url) => media.open({ title, type: 'panorama', url, isExample: property.id.startsWith('property-') })),
      (request) => media.open(request),
      (selected, reason) => void store.reportListing(selected.id, reason, selected.title),
      async (selected, patch) => {
        const session = getSession();
        if (!session || !can(session, "edit-listing")) return undefined;
        const saved = await store.updateProperty(selected.id, patch);
        if (!saved) return undefined;
        logActivity(session.name, session.role, `Quick edited listing “${patch.title ?? selected.title}”`);
        const data = store.snapshot();
        listingPortal.current?.render(data);
        const updated = data.properties.find((item) => item.id === selected.id);
        if (updated && isPublic(updated)) map.focus(updated);
        else details.close();
        return updated;
      },
      (points, onChange) => map.startBoundaryEdit(points, onChange),
      () => map.stopBoundaryEdit(),
      (points, onChange) => map.startPanoramaEdit(points, onChange),
      () => map.stopPanoramaEdit(),
    );
    // Fit the lot after the panel is in the DOM so selectionPadding() measures
    // the real panel width and offsets the camera clear of it.
    map.focus(property);
  };
  admin.onPropertyCreated = openDetails;
  map.onPropertySelect(openDetails);
  details.onClose = () => {
    map.clearSelection();
    map.hideRoutes();
    nearby.close();
    const session = getSession();
    qs<HTMLButtonElement>("#map-new-property").hidden = !(session && can(session, "edit-listing"));
  };
  const query = new URLSearchParams(location.search);
  if (query.get("view") !== "list") listingPortal.current.showMap();
  // The dedicated split workspace opens the form on load. On the plain map the
  // admin lands on the map and opens the form from the New property button.
  if (location.pathname === "/list-property") {
    listingPortal.current.showMap();
    admin.requestAccess();
  } else if (query.has("workspace")) {
    listingPortal.current.showMap();
  }
  const deepLinkId = query.get("property");
  let deepLinkProperty: Property | undefined;
  if (deepLinkId) {
    const match = store
      .snapshot()
      .properties.find((item) => item.id === deepLinkId);
    if (match) {
      listingPortal.current?.cancelPendingFrame();
      listingPortal.current?.showMap();
      listingPortal.current?.select(match.id);
      listingPortal.current?.scrollToCard(match.id);
      deepLinkProperty = match;
    }
  }
  await Promise.all([map.whenReady(), listingPortal.current.areaReady]);
  finishLoading();
  if (deepLinkProperty) openDetails(deepLinkProperty);
  window.addEventListener("keydown", (event) => {
    if (event.key === "ArrowLeft" && !qs<HTMLElement>("#media-dialog").hidden)
      media.nextGallery(-1);
    else if (
      event.key === "ArrowRight" &&
      !qs<HTMLElement>("#media-dialog").hidden
    )
      media.nextGallery(1);
    else if (event.key === "Escape") {
      if (!qs<HTMLElement>("#media-dialog").hidden) media.close();
      else if (!qs<HTMLElement>("#admin-dialog").hidden)
        qs<HTMLButtonElement>("#cancel-admin").click();
      else if (qs("#admin-panel").classList.contains("is-open")) admin.close();
      else details.close();
    }
  });
}

function setupListingPortal(
  map: MapController,
  initialData: Dataset,
  onReport: (property: Property, reason: string) => void,
) {
  const list = qs<HTMLElement>("#property-list");
  const empty = qs<HTMLElement>("#property-list-empty");
  const count = qs<HTMLElement>("#listing-count");
  const note = qs<HTMLElement>("#listing-action-note");
  const areaStatus = qs<HTMLElement>("#area-status");
  const search = qs<HTMLInputElement>("#property-search-input");
  const location = qs<HTMLInputElement>("#property-location-input");
  const minimumPrice = qs<HTMLSelectElement>("#property-min-price");
  const maximumPrice = qs<HTMLSelectElement>("#property-max-price");
  const region = qs<HTMLSelectElement>("#filter-region");
  const province = qs<HTMLSelectElement>("#filter-province");
  const city = qs<HTMLSelectElement>("#filter-city");
  const purpose = qs<HTMLSelectElement>("#filter-purpose");
  const propertyType = qs<HTMLSelectElement>("#filter-type");
  const sort = qs<HTMLSelectElement>("#filter-sort");
  const mapProvince = qs<HTMLSelectElement>("#map-filter-province");
  const mapCity = qs<HTMLSelectElement>("#map-filter-city");
  const panel = qs<HTMLElement>("#property-search");
  const filterButtons = Array.from(
    document.querySelectorAll<HTMLButtonElement>("[data-listing-filter]"),
  );
  let data = initialData;
  let filter = "All";
  let index: BoundaryIndex | undefined;
  // The map is hidden in list view, so framing waits until it is visible.
  let pendingFrame: (() => void) | undefined;
  let filteredProperties: Property[] = [];

  const mapVisible = () => document.body.classList.contains("show-map-view");
  const frame = (action: () => void) => {
    if (mapVisible()) action();
    else pendingFrame = action;
  };

  const showView = (view: "list" | "map") => {
    const showingMap = view === "map";
    document.body.classList.toggle("show-map-view", showingMap);
    const pressed: [string, boolean][] = [
      ["#show-list-button", !showingMap],
      ["#show-map-button", showingMap],
      ["#view-list-button", !showingMap],
      ["#view-map-button", showingMap],
    ];
    pressed.forEach(([selector, isPressed]) => {
      const button = document.querySelector<HTMLButtonElement>(selector);
      if (!button) return;
      button.setAttribute("aria-pressed", String(isPressed));
      button.classList.toggle("is-active", isPressed);
    });
    if (showingMap) {
      map.invalidateSize();
      const action = pendingFrame;
      pendingFrame = undefined;
      // Wait for the resize so the bounds are fitted to the real map size.
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (action) action();
        renderCards();
      }));
    } else {
      panel.scrollTo({ top: 0, behavior: "smooth" });
      renderCards();
    }
  };

  const criteria = (): ListingCriteria => ({
    term: search.value,
    location: location.value,
    status: filter,
    purpose: purpose.value as ListingCriteria["purpose"],
    propertyType: propertyType.value as ListingCriteria["propertyType"],
    minPrice: Number(minimumPrice.value) || undefined,
    maxPrice: Number(maximumPrice.value) || undefined,
    regionCode: region.value || undefined,
    provinceCode: mapProvince.value || province.value || undefined,
    cityCode: mapCity.value || city.value || undefined,
    sort: sort.value as ListingSort,
  });

  // Render the list in pages and reveal more as the panel scrolls near the
  // bottom. This keeps the DOM small so a large dataset stays responsive.
  const PAGE_SIZE = 12;
  let pageProperties: Property[] = [];
  let renderedCount = 0;
  let ratingsMap = providerRatings(data.reviews);
  let providersMap = new Map(data.providers.map((item) => [item.id, item]));
  const sentinel = document.createElement("div");
  sentinel.className = "property-list-sentinel";
  sentinel.setAttribute("aria-hidden", "true");

  const syncMapCities = () => {
    const selected = mapCity.value;
    const entries = new Map<string, string>();
    if (index) {
      index.cities
        .filter((entry) => !mapProvince.value || entry.province === mapProvince.value)
        .forEach((entry) => entries.set(entry.code, entry.name));
    } else {
      publicListings(data)
        .filter((property) => !mapProvince.value || property.adminArea?.provinceCode === mapProvince.value)
        .forEach((property) => {
          const area = property.adminArea;
          if (area?.cityCode && area.city) entries.set(area.cityCode, area.city);
        });
    }
    const cities = [...entries].sort((a, b) => a[1].localeCompare(b[1]));
    mapCity.replaceChildren(
      new Option("All cities", ""),
      ...cities.map(([code, name]) => new Option(name, code)),
    );
    mapCity.value = entries.has(selected) ? selected : "";
    mapCity.disabled = !mapProvince.value || cities.length === 0;
  };

  const syncMapProvinces = () => {
    const selected = mapProvince.value;
    const entries = new Map<string, string>();
    if (index) {
      index.provinces.forEach((entry) => entries.set(entry.code, entry.name));
    } else {
      publicListings(data).forEach((property) => {
        const area = property.adminArea;
        if (area?.provinceCode && area.province) entries.set(area.provinceCode, area.province);
      });
    }
    const provinces = [...entries].sort((a, b) => a[1].localeCompare(b[1]));
    mapProvince.replaceChildren(
      new Option("All provinces", ""),
      ...provinces.map(([code, name]) => new Option(name, code)),
    );
    mapProvince.value = entries.has(selected) ? selected : "";
    syncMapCities();
  };

  const buildCard = (property: Property) => {
    const card = propertyCard(property, {
      provider: providersMap.get(property.providerId ?? ""),
      rating: ratingsMap.get(property.providerId ?? ""),
      onShare: async () => {
        note.textContent = await shareListing(
          property.id,
          property.title,
          areaLabel(property),
        );
      },
      onReport: (reason) => {
        onReport(property, reason);
        note.textContent = `Thank you. ${property.title} was flagged for staff review.`;
      },
    });
    // Hovering a card highlights its map marker, so the two views stay linked.
    card.addEventListener("pointerenter", () => map.peek(property.id));
    card.addEventListener("pointerleave", () => map.peek(null));
    return card;
  };

  const appendNextPage = () => {
    const next = pageProperties.slice(renderedCount, renderedCount + PAGE_SIZE);
    if (next.length === 0) return;
    const fragment = document.createDocumentFragment();
    next.forEach((property) => fragment.append(buildCard(property)));
    list.insertBefore(fragment, sentinel);
    renderedCount += next.length;
    if (renderedCount >= pageProperties.length) pageObserver.unobserve(sentinel);
  };

  const pageObserver = new IntersectionObserver(
    (entries) => {
      if (entries.some((entry) => entry.isIntersecting)) appendNextPage();
    },
    { root: panel, rootMargin: "500px 0px" },
  );

  // Render pages until the card for this id exists (for deep links and selection).
  const ensureRendered = (propertyId: string) => {
    while (
      renderedCount < pageProperties.length &&
      !pageProperties.slice(0, renderedCount).some((item) => item.id === propertyId)
    ) {
      appendNextPage();
    }
  };

  const renderCards = () => {
    const properties = mapVisible()
      ? listingsInBounds(filteredProperties, map.viewportBounds())
      : filteredProperties;
    ratingsMap = providerRatings(data.reviews);
    providersMap = new Map(data.providers.map((item) => [item.id, item]));
    pageProperties = properties;
    renderedCount = 0;
    pageObserver.unobserve(sentinel);
    list.replaceChildren(sentinel);
    list.removeAttribute("aria-busy");
    appendNextPage();
    if (renderedCount < pageProperties.length) pageObserver.observe(sentinel);
    count.textContent = mapVisible()
      ? `${properties.length} ${properties.length === 1 ? "lot" : "lots"} in this map area`
      : `${properties.length} ${properties.length === 1 ? "lot" : "lots"}`;
    empty.hidden = properties.length > 0;
  };

  const render = (nextData: Dataset = data) => {
    const changedData = nextData !== data;
    data = nextData;
    if (changedData) syncMapProvinces();
    filteredProperties = filterListings(data, criteria());
    // Filters control the available markers. The side list is narrowed further
    // by the current map bounds without removing off-screen markers.
    map.render({ ...data, properties: filteredProperties });
    renderCards();
  };

  map.onViewportChange(renderCards);

  const select = (propertyId: string) => {
    ensureRendered(propertyId);
    list.querySelectorAll<HTMLElement>("[data-property-id]").forEach((card) => {
      const selected = card.dataset.propertyId === propertyId;
      card.classList.toggle("is-selected", selected);
      card.setAttribute("aria-current", selected ? "true" : "false");
    });
  };

  const fillOptions = (
    select: HTMLSelectElement,
    placeholder: string,
    entries: { code: string; name: string }[],
    value = "",
  ) => {
    select.replaceChildren(
      new Option(placeholder, ""),
      ...entries.map((entry) => new Option(entry.name, entry.code)),
    );
    select.value = entries.some((entry) => entry.code === value) ? value : "";
  };

  const syncAreaOptions = () => {
    if (!index) return;
    fillOptions(
      province,
      "All provinces",
      index.provinces.filter((item) => !region.value || item.region === region.value),
      province.value,
    );
    fillOptions(
      city,
      "All cities",
      province.value
        ? index.cities.filter((item) => item.province === province.value)
        : [],
      city.value,
    );
    city.disabled = !province.value;
  };

  // The map top-bar selects (mapProvince/mapCity) are the source of truth on the
  // public map; the sidebar selects mirror them. Read whichever is set so the
  // area outline follows the selection even if the two ever fall out of sync.
  const selectedProvinceCode = () => mapProvince.value || province.value;
  const selectedCityCode = () => mapCity.value || city.value;

  // Reset frame: the whole country from the region extent, matching first load.
  // Falls back to the listing markers only if the boundary file is unavailable.
  const frameCountry = () => {
    void boundaries
      .countryBounds()
      .then((bbox) => map.frameBounds(bbox))
      .catch(() => map.showAll());
  };

  const showSelectedArea = async () => {
    if (!index) return;
    const provinceCode = selectedProvinceCode();
    const cityCode = selectedCityCode();
    const provinceEntry = index.provinces.find((item) => item.code === provinceCode);
    const cityEntry = index.cities.find((item) => item.code === cityCode);
    const target = cityEntry ?? provinceEntry;
    if (!target || !provinceEntry) {
      // No province picked: outline the whole region when one is selected.
      const regionEntry = index.regions.find((item) => item.code === region.value);
      if (!regionEntry) {
        areaStatus.textContent = "";
        frame(() => {
          map.showArea();
          frameCountry();
        });
        return;
      }
      areaStatus.textContent = `Showing listings inside ${regionEntry.name}.`;
      try {
        const outline = await boundaries.regionOutline(regionEntry.code);
        // Ignore the result if the selection changed while the outline loaded.
        if (region.value !== regionEntry.code || selectedProvinceCode()) return;
        if (!outline) {
          frame(() => {
            map.showArea();
            map.showAll();
          });
          return;
        }
        frame(() => map.showArea(outline as Feature, featureBounds(outline)));
      } catch {
        areaStatus.textContent = `Showing listings inside ${regionEntry.name}. The outline could not be loaded.`;
      }
      return;
    }
    areaStatus.textContent = `Showing listings inside ${target.name}.`;
    try {
      const outline = await boundaries.outline(provinceEntry.code, cityEntry?.code);
      // Ignore the result if the selection changed while the outline loaded.
      if ((selectedCityCode() || selectedProvinceCode()) !== target.code) return;
      // Frame the real outline geometry when we have it, falling back to the
      // index bbox only when the outline could not be loaded.
      const box = outline ? featureBounds(outline) : target.bbox;
      frame(() => map.showArea(outline as Feature | undefined, box));
    } catch {
      areaStatus.textContent = `Showing listings inside ${target.name}. The outline could not be loaded.`;
    }
  };

  const onAreaChange = (changed: HTMLSelectElement) => {
    if (changed === region) {
      province.value = "";
      city.value = "";
    } else if (changed === province) {
      city.value = "";
      const entry = index?.provinces.find((item) => item.code === province.value);
      if (entry) region.value = entry.region;
    }
    syncAreaOptions();
    render();
    void showSelectedArea();
  };

  [search, location, minimumPrice, maximumPrice, purpose, propertyType, sort].forEach(
    (control) => control.addEventListener("input", () => render()),
  );
  [region, province, city].forEach((control) =>
    control.addEventListener("change", () => onAreaChange(control)),
  );
  mapProvince.addEventListener("change", () => {
    mapCity.value = "";
    province.value = "";
    city.value = "";
    // Clear the region too, so returning to "All provinces" frames the whole
    // country instead of staying zoomed to the last province's region.
    region.value = "";
    syncMapCities();
    if (index && mapProvince.value) {
      province.value = mapProvince.value;
      const entry = index.provinces.find((item) => item.code === mapProvince.value);
      if (entry) region.value = entry.region;
    }
    syncAreaOptions();
    render();
    void showSelectedArea();
  });
  mapCity.addEventListener("change", () => {
    city.value = mapCity.value;
    render();
    void showSelectedArea();
  });
  const setStatusFilter = (value: string) => {
    filter = value;
    filterButtons.forEach((item) => {
      const active = item.dataset.listingFilter === value;
      item.classList.toggle("is-active", active);
      item.setAttribute("aria-pressed", String(active));
    });
  };
  filterButtons.forEach((button) =>
    button.addEventListener("click", () => {
      setStatusFilter(button.dataset.listingFilter || "All");
      render();
    }),
  );
  qs("#clear-filters").addEventListener("click", () => {
    [search, location, minimumPrice, maximumPrice, purpose, propertyType, region, province, city].forEach(
      (control) => (control.value = ""),
    );
    sort.value = "recommended";
    setStatusFilter("All");
    syncAreaOptions();
    render();
    void showSelectedArea();
  });
  qs("#show-list-button").addEventListener("click", () => showView("list"));
  qs("#show-map-button").addEventListener("click", () => showView("map"));
  qs("#view-list-button").addEventListener("click", () => showView("list"));
  qs("#view-map-button").addEventListener("click", () => showView("map"));
  const scrollToCard = (propertyId: string) => {
    ensureRendered(propertyId);
    const card = list.querySelector<HTMLElement>(
      `[data-property-id="${CSS.escape(propertyId)}"]`,
    );
    card?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };

  // Filters can arrive in the URL from the homepage search.
  const params = new URLSearchParams(window.location.search);
  search.value = params.get("q") ?? "";
  purpose.value = params.get("purpose") ?? "";
  propertyType.value = params.get("type") ?? "";
  if (params.get("sort")) sort.value = params.get("sort") ?? "recommended";
  syncMapProvinces();
  const requestedProvince = params.get("province") ?? "";
  if ([...mapProvince.options].some((option) => option.value === requestedProvince)) {
    mapProvince.value = requestedProvince;
    syncMapCities();
    const requestedCity = params.get("city") ?? "";
    if ([...mapCity.options].some((option) => option.value === requestedCity)) {
      mapCity.value = requestedCity;
    }
  }
  render(initialData);
  // First load frames the whole Philippines, same as clearing the filters.
  frame(frameCountry);

  areaStatus.textContent = "Loading official area list…";
  const areaReady = boundaries
    .index()
    .then((loaded) => {
      index = loaded;
      syncMapProvinces();
      // Re-apply a deep-linked province/city now that the full index is loaded.
      // Before it arrives, syncMapProvinces only lists provinces that have a
      // listing, so a link to any other area was dropped on first pass.
      if (!mapProvince.value && requestedProvince &&
        [...mapProvince.options].some((option) => option.value === requestedProvince)) {
        mapProvince.value = requestedProvince;
        syncMapCities();
        const requestedCity = params.get("city") ?? "";
        if ([...mapCity.options].some((option) => option.value === requestedCity)) {
          mapCity.value = requestedCity;
        }
      }
      fillOptions(region, "All regions", index.regions, params.get("region") ?? "");
      province.replaceChildren(
        new Option("All provinces", ""),
        ...index.provinces.map((entry) => new Option(entry.name, entry.code)),
      );
      province.value = params.get("province") ?? "";
      const provinceEntry = index.provinces.find((item) => item.code === province.value);
      if (provinceEntry) region.value = provinceEntry.region;
      syncAreaOptions();
      city.value = params.get("city") ?? "";
      if (mapProvince.value) {
        province.value = mapProvince.value;
        const selectedProvince = index.provinces.find((item) => item.code === mapProvince.value);
        if (selectedProvince) region.value = selectedProvince.region;
        syncAreaOptions();
        city.value = mapCity.value;
      }
      areaStatus.textContent = "";
      if (region.value || province.value || mapProvince.value) {
        render();
        void showSelectedArea();
      }
    })
    .catch(() => {
      [region, province, city].forEach((control) => (control.disabled = true));
      areaStatus.textContent =
        "Official area search is unavailable right now. Keyword and price filters still work.";
    });

  return {
    render,
    select,
    scrollToCard,
    showMap: () => showView("map"),
    showList: () => showView("list"),
    areaReady,
    /** Replaces any queued framing, e.g. when a deep link focuses one listing. */
    cancelPendingFrame: () => {
      pendingFrame = undefined;
    },
  };
}

function finishLoading(): void {
  const loading = document.querySelector<HTMLElement>("#explorer-loading");
  if (!loading || loading.classList.contains("is-leaving")) return;
  loading.classList.add("is-leaving");
  loading.setAttribute("aria-hidden", "true");
  window.setTimeout(() => {
    loading.hidden = true;
  }, 320);
}

interface CardOptions {
  provider?: Provider;
  rating?: ProviderRating;
  onShare: () => void | Promise<void>;
  onReport: (reason: string) => void;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function propertyCard(property: Property, options: CardOptions): HTMLElement {
  const card = el("article", "property-card");
  card.dataset.propertyId = property.id;
  const link = el("a", "property-card-button");
  link.href = `/property/${encodeURIComponent(property.id)}`;
  link.setAttribute("aria-label", `View details for ${property.title}`);

  const media = el("span", "property-card-media");
  const imageUrl = property.media?.images?.[0]?.url ?? "/images/sample-aerial-lot-plan.webp";
  const image = document.createElement("img");
  image.src = imageUrl;
  image.alt = "";
  image.loading = "lazy";
  media.append(image);
  media.append(
    el("span", `card-status status-${property.status.toLocaleLowerCase()}`, property.status),
  );

  const content = el("span", "property-card-content");
  const badges = el("span", "property-card-badges");
  if (property.review === "reviewed") {
    const reviewed = el("span", "card-badge card-badge-reviewed");
    reviewed.append(phosphorIcon("seal-check"), document.createTextNode("Staff reviewed"));
    badges.append(reviewed);
  }
  if (property.assistedBy)
    badges.append(el("span", "card-badge", "Assisted listing"));
  if (badges.childElementCount > 0) content.append(badges);
  content.append(
    el("strong", "property-card-price", formatPrice(property)),
    el("span", "property-card-title", property.title),
    el("span", "property-card-address", areaLabel(property)),
    el("span", "property-card-facts", `Lot size ${property.area}${property.measurements ? ` · ${property.measurements}` : ""}`),
    el("span", "property-card-land-use", property.landUse ?? "Open development land"),
  );
  if (options.provider)
    content.append(
      el(
        "span",
        "property-card-provider",
        `${options.provider.name} · ${options.rating ? `★ ${options.rating.average.toFixed(1)} (${options.rating.count})` : "No reviews yet"}`,
      ),
    );
  link.append(media, content);

  const tools = el("div", "property-card-tools");
  const toolButton = (iconName: string, label: string, accessibleName: string) => {
    const button = el("button", "card-tool");
    button.type = "button";
    button.setAttribute("aria-label", `${accessibleName}: ${property.title}`);
    button.append(phosphorIcon(iconName), document.createTextNode(label));
    return button;
  };
  const shareButton = toolButton("share-network", "Share", "Share listing");
  shareButton.addEventListener("click", () => void options.onShare());
  const reportButton = toolButton("flag", "Report", "Report listing");
  reportButton.setAttribute("aria-expanded", "false");
  const reasons = el("div", "card-report-reasons");
  reasons.hidden = true;
  reasons.setAttribute("role", "group");
  reasons.setAttribute("aria-label", `Reason for reporting ${property.title}`);
  REPORT_REASONS.forEach((reason) => {
    const button = el("button", "card-report-reason", reason);
    button.type = "button";
    button.addEventListener("click", () => {
      options.onReport(reason);
      reasons.hidden = true;
      reportButton.setAttribute("aria-expanded", "false");
      reportButton.replaceChildren(phosphorIcon("flag"), document.createTextNode("Reported"));
      reportButton.disabled = true;
    });
    reasons.append(button);
  });
  reportButton.addEventListener("click", () => {
    reasons.hidden = !reasons.hidden;
    reportButton.setAttribute("aria-expanded", String(!reasons.hidden));
  });
  tools.append(shareButton, reportButton);
  card.append(link, tools, reasons);
  return card;
}

function renderAgent(agent?: Agent): void {
  if (!agent) return;
  const card = qs<HTMLElement>("#agent-card");
  card.hidden = false;
  const close = qs<HTMLButtonElement>("#agent-close");
  if (!close.dataset.bound) {
    close.dataset.bound = "1";
    close.addEventListener("click", () => {
      card.hidden = true;
    });
  }
  qs("#agent-initials").textContent = agent.initials || "EC";
  qs("#agent-name").textContent = agent.name || "Property specialist";
  qs("#agent-role").textContent = agent.role || "Property Specialist";
  qs("#agent-phone").textContent =
    `Call: ${agent.phoneDisplay || "Not supplied"}`;
  qs<HTMLAnchorElement>("#agent-call").href = agent.phoneHref
    ? `tel:${agent.phoneHref}`
    : "#";
  qs<HTMLAnchorElement>("#agent-message").href = agent.messengerUrl || "#";
}
