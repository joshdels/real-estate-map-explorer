"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { List, MapTrifold, Plus, WarningCircle } from "@phosphor-icons/react";
import { useStaffPropertyMap } from "@/hooks/use-staff-property-map";
import { areaLabel, formatPrice, listingsInBounds, type ListingBounds } from "@/lib/listings";
import type { Dataset, Property, ReviewState } from "@/lib/types";

type Props = {
  data: Dataset;
  ready: boolean;
  updateProperty: (property: Property, patch: Partial<Omit<Property, "id">>, message: string) => Promise<void>;
};

type ReviewFilter = "all" | ReviewState | "unassigned";

export function StaffPropertyWorkspace({ data, ready, updateProperty }: Props) {
  const [query, setQuery] = useState("");
  const [providerId, setProviderId] = useState("all");
  const [review, setReview] = useState<ReviewFilter>("all");
  const [province, setProvince] = useState("all");
  const [municipality, setMunicipality] = useState("all");
  const [selectedId, setSelectedId] = useState<string>();
  const [mobileView, setMobileView] = useState<"map" | "list">("list");
  const [bounds, setBounds] = useState<ListingBounds | null>(null);

  const providerNames = useMemo(
    () => new Map(data.providers.map((provider) => [provider.id, provider.name])),
    [data.providers],
  );
  // Province and municipality options come from the listings' official areas.
  const provinces = useMemo(() => {
    const map = new Map<string, string>();
    for (const property of data.properties) {
      const area = property.adminArea;
      if (area?.provinceCode) map.set(area.provinceCode, area.province);
    }
    return [...map].map(([code, name]) => ({ code, name })).sort((a, b) => a.name.localeCompare(b.name));
  }, [data.properties]);
  const municipalities = useMemo(() => {
    const map = new Map<string, string>();
    for (const property of data.properties) {
      const area = property.adminArea;
      if (!area?.cityCode || !area.city) continue;
      if (province !== "all" && area.provinceCode !== province) continue;
      map.set(area.cityCode, area.city);
    }
    return [...map].map(([code, name]) => ({ code, name })).sort((a, b) => a.name.localeCompare(b.name));
  }, [data.properties, province]);

  const filtered = useMemo(() => {
    const search = query.trim().toLocaleLowerCase();
    return data.properties.filter((property) => {
      if (providerId !== "all" && (property.providerId ?? "unassigned") !== providerId) return false;
      if (review === "unassigned" && property.providerId) return false;
      if (review !== "all" && review !== "unassigned" && property.review !== review) return false;
      if (province !== "all" && property.adminArea?.provinceCode !== province) return false;
      if (municipality !== "all" && property.adminArea?.cityCode !== municipality) return false;
      if (!search) return true;
      const words = `${property.title} ${property.address} ${areaLabel(property)} ${providerNames.get(property.providerId ?? "") ?? ""}`.toLocaleLowerCase();
      return words.includes(search);
    });
  }, [data.properties, providerId, providerNames, query, review, province, municipality]);
  // The visible list follows the map: panning or zooming narrows it to what is in view.
  const visible = useMemo(
    () => (bounds ? listingsInBounds(filtered, bounds) : filtered),
    [filtered, bounds],
  );
  const selected = data.properties.find((property) => property.id === selectedId);
  const mapData = useMemo(() => ({ ...data, properties: filtered }), [data, filtered]);
  const mapRef = useStaffPropertyMap(
    mapData,
    selected,
    (property) => {
      setSelectedId(property.id);
      setMobileView("list");
    },
    setBounds,
  );

  const choose = (property: Property) => {
    setSelectedId(property.id);
    setMobileView("map");
  };

  return (
    <section className="staff-property-manager" aria-labelledby="properties-title">
      <header className="staff-manager-toolbar">
        <div>
          <h2 id="properties-title">Properties</h2>
          <p>{visible.length} {visible.length === 1 ? "lot" : "lots"} in this map view{bounds && visible.length !== filtered.length ? ` of ${filtered.length} matching` : ""}</p>
        </div>
        <a className="primary-action" href="/list-property"><Plus aria-hidden="true" /> Add property</a>
      </header>

      <div className="staff-property-filters" aria-label="Property filters">
        <label className="staff-search"><span>Search</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Area, property, or provider" /></label>
        <label><span>Province</span><select value={province} onChange={(event) => { setProvince(event.target.value); setMunicipality("all"); }}>
          <option value="all">All provinces</option>
          {provinces.map((item) => <option key={item.code} value={item.code}>{item.name}</option>)}
        </select></label>
        <label><span>Municipality or city</span><select value={municipality} onChange={(event) => setMunicipality(event.target.value)}>
          <option value="all">All municipalities</option>
          {municipalities.map((item) => <option key={item.code} value={item.code}>{item.name}</option>)}
        </select></label>
        <label><span>Provider</span><select value={providerId} onChange={(event) => setProviderId(event.target.value)}>
          <option value="all">All providers</option>
          <option value="unassigned">No provider assigned</option>
          {data.providers.map((provider) => <option key={provider.id} value={provider.id}>{provider.name}</option>)}
        </select></label>
        <label><span>Status</span><select value={review} onChange={(event) => setReview(event.target.value as ReviewFilter)}>
          <option value="all">All statuses</option>
          <option value="pending">Needs review</option>
          <option value="reviewed">Reviewed</option>
          <option value="suspended">Archived</option>
          <option value="unassigned">No provider assigned</option>
        </select></label>
      </div>

      <div className="staff-mobile-view" role="group" aria-label="Property workspace view">
        <button type="button" aria-pressed={mobileView === "map"} onClick={() => setMobileView("map")}><MapTrifold aria-hidden="true" /> Map</button>
        <button type="button" aria-pressed={mobileView === "list"} onClick={() => setMobileView("list")}><List aria-hidden="true" /> Listings</button>
      </div>

      <div className={`staff-property-split is-${mobileView}`}>
        <div className="staff-map-pane" aria-label="Map of managed properties">
          <div className="staff-map" ref={mapRef} />
          <p className="staff-map-credit">Esri aerial map. Plot lines are approximate and not surveyed.</p>
        </div>
        <div className="staff-list-pane">
          {!ready ? <p className="empty-state" role="status">Loading property data...</p> : null}
          {ready && visible.length === 0 ? (
            <p className="empty-state">{filtered.length === 0 ? "No properties match these filters." : "No properties in this map view. Zoom out or pan the map."}</p>
          ) : null}
          <ul className="staff-property-list">
            {visible.map((property) => (
              <li key={property.id} className={selectedId === property.id ? "is-selected" : undefined}>
                <button type="button" onClick={() => choose(property)} aria-label={`Show ${property.title} on the map`}>
                  <span className="staff-property-title">{property.title}</span>
                  <span>{formatPrice(property)} · {areaLabel(property)}</span>
                  <span>{providerNames.get(property.providerId ?? "") ?? "No provider assigned"}</span>
                  <span className={`review-label review-${property.review ?? "pending"}`}>{property.review === "reviewed" ? "Reviewed" : property.review === "suspended" ? "Archived" : "Needs review"}</span>
                </button>
              </li>
            ))}
          </ul>

          {selected ? (
            <section className="staff-property-editor" aria-labelledby="selected-property-title">
              <div>
                <h3 id="selected-property-title">{selected.title}</h3>
                <Link href={`/property/${encodeURIComponent(selected.id)}`}>Open public page</Link>
              </div>
              {!selected.providerId ? <p className="staff-property-warning"><WarningCircle aria-hidden="true" /> This plot has no provider assigned.</p> : null}
              <label>Provider
                <select value={selected.providerId ?? ""} onChange={(event) => void updateProperty(selected, { providerId: event.target.value || undefined, groupId: undefined }, event.target.value ? `Assigned a provider to “${selected.title}”.` : `Removed the provider from “${selected.title}”.`)}>
                  <option value="">No provider assigned</option>
                  {data.providers.map((provider) => <option key={provider.id} value={provider.id}>{provider.name}</option>)}
                </select>
              </label>
              <div className="staff-editor-actions">
                {selected.review === "pending" ? <button className="primary-action" type="button" onClick={() => void updateProperty(selected, { review: "reviewed" }, `Marked “${selected.title}” as reviewed.`)}>Mark reviewed</button> : null}
                {selected.review === "suspended" ? <button className="secondary-action" type="button" onClick={() => void updateProperty(selected, { review: "pending" }, `Restored “${selected.title}” to the review queue.`)}>Restore</button> : <button className="secondary-action danger" type="button" onClick={() => void updateProperty(selected, { review: "suspended" }, `Archived “${selected.title}”.`)}>Archive</button>}
              </div>
            </section>
          ) : null}
        </div>
      </div>
    </section>
  );
}
