# Frontend to backend connectivity

How the Next.js app (Smart Property Solutions) connects to the sibling Django
REST + PostGIS backend (`real-estate-map-explorer-backend`), what happens when
the backend is unreachable, and where data is cached.

The Django backend is the single source of truth. The product ships **no
fictional sample data as live content**: the first paint is an empty skeleton
and the live dataset is loaded from the backend. When the backend cannot be
reached the UI shows a neutral **"not connected"** state (and detail pages
render the 404 page); it never falls back to sample data.

## Connectivity graph

```mermaid
flowchart TD
  subgraph Browser["Browser (Next.js app, origin :3000)"]
    React["React surfaces<br/>(providers, dashboard, staff)"]
    Explorer["Imperative MapLibre explorer<br/>(/ and /explore)"]
    UseDataset["useDataset() hook<br/>status: loading | ready | not-connected"]
    Store["PropertyStore<br/>(single instance per page load)"]
    Repo["DjangoRepository<br/>(credentials: include)"]
    NotConn["NotConnected panel / retry<br/>(backend unreachable)"]
    React --> UseDataset --> Store --> Repo
    Explorer --> Store
    UseDataset -. on failure .-> NotConn
  end

  subgraph SSR["Next.js server (SSR / build)"]
    ServerLoad["loadServerDataset()<br/>GET /dataset, revalidate 60s"]
    Pages["property/[id], providers/[id]<br/>notFound() when missing"]
    Sitemap["sitemap.ts (async)"]
    ServerLoad --> Pages
    ServerLoad --> Sitemap
  end

  subgraph Backend["Django REST + PostGIS (:8000)"]
    API["/api/v1/*"]
    DatasetView["GET/PUT /dataset<br/>(whole-dataset JSON blob)"]
    Auth["/auth/* (JWT HttpOnly cookies)"]
    Media["/media/*"]
    Lots["GET /lots.geojson"]
    Routes["GET /routes.geojson"]
    PG[("PostGIS<br/>AppDataset JSON,<br/>LotGeometry, RouteGeometry")]
    API --> DatasetView --> PG
    API --> Auth
    API --> Media
    API --> Lots --> PG
    API --> Routes --> PG
  end

  subgraph Worker["Celery worker + Redis"]
    Task["build_route_geometries<br/>(property to destination lines)"]
  end

  Repo -->|"GET/PUT /api/v1/dataset"| DatasetView
  Repo -->|"login / refresh"| Auth
  ServerLoad -->|"GET /api/v1/dataset (public)"| DatasetView
  DatasetView -. enqueue after write .-> Task
  Task --> PG
```

## Endpoints and callers

| Endpoint | Method | Auth | Called by |
| --- | --- | --- | --- |
| `/api/v1/dataset` | GET | public | `DjangoRepository.load` (client), `loadServerDataset` (SSR), seeding |
| `/api/v1/dataset` | PUT | JWT cookie (staff or own-provider client) | `DjangoRepository.save` via `PropertyStore.persist` |
| `/api/v1/auth/login/`, `/auth/user/`, refresh, logout | POST/GET | cookie | `src/lib/django-auth.ts`, login card, explorer auth |
| `/api/v1/media/*` | POST/GET | cookie for writes | `src/lib/media-upload.ts` |
| `/api/v1/lots.geojson` | GET | public | map lot boundaries |
| `/api/v1/routes.geojson` | GET | public | map route lines (built in the background) |

## Not-connected behavior

- **Client (`useDataset`)**: `createRepository()` throws `BackendConnectionError`
  when `NEXT_PUBLIC_API_URL` is set but unreachable. `PropertyStore` no longer
  swaps to a local sample repository. The hook exposes
  `status: "loading" | "ready" | "not-connected"`, plus `failed`, `error`, and
  `retry()`. Surfaces render `<NotConnected>` with a retry button; the explorer
  shows "Not connected to the listing service."
- **Writes**: a failed save rejects to the caller with a clear message instead of
  silently writing fictional data to browser storage.
- **SSR**: `loadServerDataset()` returns `null` when the backend is not
  configured or unreachable. `property/[id]` and `providers/[id]` then call
  `notFound()` (renders the 404 page with a `noindex` tag); `sitemap.ts` lists
  only the core pages. In Next 16's streaming model the 404 page may be served
  with a 200 status once the shell has streamed, but the not-found UI and
  `noindex` tag are always correct (see `node_modules/next/dist/docs` →
  functions/not-found).
- **Development escape hatch**: `NEXT_PUBLIC_USE_LOCAL_DATA=true` uses an empty
  browser-local repository instead of the backend. It is never the default and
  is ignored in production.

## Caching

- **Next.js data cache (server)**: `loadServerDataset()` fetches with
  `next: { revalidate: 60 }`, so repeated SSR renders and the sitemap reuse a
  cached dataset for up to 60 seconds instead of hitting the backend each time.
- **Single client store**: `getStore()` builds one `PropertyStore` per page load,
  shared by every React surface and the explorer, so the dataset is fetched once
  per load. `retry()` / `resetStore()` drop it to reconnect; `mutate()`
  re-snapshots all surfaces after a write.
- **Backend PostGIS**: lot and route geometries are stored and indexed in
  PostGIS and served as GeoJSON, so the map does not recompute them. Route lines
  are the cached output of the Celery task.

## Background route building (Celery)

The dataset blob keeps the lightweight route link (`propertyId`,
`destinationId`). The heavier line geometry is built off the request path:

1. A dataset `PUT` saves the blob and syncs lot geometry, then enqueues
   `build_route_geometries.delay(payload)` and returns immediately. The write
   never blocks on or conflicts with route work.
2. The Celery worker builds one `RouteGeometry` line (listing point to
   destination point, SRID 4326) per route and prunes stale ones.
3. The map reads the lines from `GET /api/v1/routes.geojson`.

Run it for real with Redis and `celery -A config worker`. In the backend's local
settings (and tests) `CELERY_TASK_ALWAYS_EAGER=true`, so routes are built inline
without a broker.
