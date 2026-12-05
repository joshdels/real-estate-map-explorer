# AGENTS.md — `src/explorer/` (map explorer modules)

Imperative browser modules behind `/` and `/explore`. Adds to the root and `src/AGENTS.md`. They attach to the markup in `src/components/explorer/map-explorer.tsx`.

- `main.ts` — composition and the listing portal (filters, cards, share, report, URL parameters). Keep feature logic out of it.
- `map-controller.ts` — the only owner of the MapLibre instance: markers, selection, routes, measurements, draft boundary, and the administrative-area outline (`showArea`).
- `admin.ts` — the listing workspace: property form, utilities, routes, destinations, local reports.
- `details.ts`, `media-viewer.ts`, `auth.ts`, `config.ts`, `dom.ts` — details panel, media dialog, Django API authentication, map config, `qs()`.

## Rules

- Filtering, ranking, and viewport bounds checks come from `@/lib/listings`. Filter-matching listings become markers; the side list is narrowed further to the visible map bounds.
- Marker clicks open a preview without moving the camera. `focus()` frames and highlights only for programmatic selection such as a deep link.
- Selected lots use panel-aware camera padding. On wide map pages, reserve the left details panel and place the lot in the clear map area to its right; on mobile, reserve the bottom sheet. Keep useful space on every edge and allow close parcel zoom.
- Show a selected lot's parcel outline only at close zoom. At regional and country zoom, use the same price marker or cluster styling as other listings while keeping the detail panel open.
- The map is hidden in list view. Queue framing with the portal's `frame()` helper instead of calling `fitBounds` on a hidden map.
- Accepted URL parameters: `q`, `region`, `province`, `city`, `purpose`, `type`, `sort`, `view=map`, `view=list`, `property=<id>`, `workspace`. The map is the default view.
- `initializeApp()` runs once per page load. Navigation into and out of the map must be a full page load.
- MapLibre needs the same-origin worker: `maplibregl.setWorkerUrl("/maplibre-gl-worker.mjs")`. Refresh `public/maplibre-gl-worker.mjs` when upgrading `maplibre-gl`.
- ArcGIS imagery and its road overlay stop native tile requests at `config.maxNativeZoom`. Keep that cap below placeholder-only levels so closer camera zoom enlarges the last available tile instead of showing ArcGIS's “map data not available” image.
- Build DOM with `createElement` and `textContent`. Never assign user or dataset text to `innerHTML`.
- The selected-lot panel exposes Quick edit only to administrators. Its boundary editor uses draggable MapLibre corner markers and click-to-add points. Save through `PropertyStore`, refresh the listing portal, and keep the edited map selection focused.
- Administrators see **New property** on the public map. It opens the drawing sidebar in place, starts boundary pinning, then opens the new lot's detail panel after save without reloading. Archiving from Quick edit preserves the record as suspended and removes it from every public surface until staff restore it.
- New-property creation starts with the approximate boundary. Show neighboring saved lot outlines while drawing, warn when the draft touches or overlaps one, and do not save an overlapping boundary.
- Hide **Report this listing** from administrator and employee sessions. Public visitors and clients may still report a listing.
- Quick edit sends image files to Django's authenticated media endpoint. It stores only returned HTTP(S) URLs in the public dataset; never embed file data or credentials.
- New listings get `adminArea` from `boundaries.locate()`; save the listing even when the lookup fails.
- Keep 360 view points hidden until **360 views** is pressed, then hide them when selection closes or changes. Clicking a small circular point opens its embedded viewer.
- Keep zoom controls but do not show a compass, `N` badge, or separate north marker.
- Nearby route places cluster separately by category through zoom 14. Category filters hide the other cluster sources and route lines. Keep the category-colored route trails visible at overview zoom, and reserve both open side panels when framing a selected place.
- While nearby routes are open, keep one large pointed origin pin anchored to the selected lot. It must remain visually distinct from every place category and cluster.
- Create dynamic icons with `phosphorIcon(name)` from `dom.ts`; use regular Phosphor class names from the official catalog. Do not insert SVG strings, use `innerHTML`, or fall back to emoji/Unicode pictograms. Static explorer markup may use matching `ph ph-*` classes.
