# Smart Property Solutions

A Next.js App Router + TypeScript application for Philippine land shown on a satellite map. Sellers manage their land, buyers open map markers to see details, and staff review listings and reports.

![Homepage hero: find land on the map, sell land to ready buyers](docs/screenshots/homepage-hero.png)

## Screenshots

### Explore the map

Browse every listing on a satellite map. Price markers cluster by area and show a range as you zoom out, and each provider has a contact card with a direct call and a link to their page. Choosing a province draws the official administrative outline and filters the markers to that area.

| National overview | Province filter |
| --- | --- |
| ![Satellite map of the Philippines with clustered price markers and a provider contact card](docs/screenshots/map-national-overview.png) | ![Davao del Sur selected, its administrative boundary outlined on the map](docs/screenshots/map-province-boundary.png) |

### Understand a lot

Open a lot to see its price, size, status, photos, utilities, and official area. **Nearby routes** lists schools, food, healthcare, and more within 1.5 km, grouped by category and drawn on the map. **Lot Layout** shows geodesic edge lengths and perimeter (estimates, not surveys), and **360 views** opens look-around points captured on the lot.

| Nearby routes: schools | Nearby routes: healthcare |
| --- | --- |
| ![Lot detail with a nearby schools panel and routes drawn on the map](docs/screenshots/lot-nearby-routes-schools.png) | ![Lot detail with a nearby healthcare panel and a route to a hospital](docs/screenshots/lot-nearby-routes-health.png) |

| Lot Layout dimensions | Utilities and 360 views |
| --- | --- |
| ![Lot boundary with edge lengths and corners labelled on the satellite view](docs/screenshots/lot-layout-dimensions.png) | ![Utilities list and 360 view points for a lot](docs/screenshots/lot-utilities-360.png) |

![Full-screen 360 view captured inside a lot](docs/screenshots/lot-360-view.png)

## Highlights

- Listing media supports ordered photos with buyer-facing titles and coordinate-based 360 view points that buyers can toggle on the lot map. The fictional seed includes ordered sample photos and two map-based 360 view points for every lot.
- Nearby routes use OpenStreetMap place data with compact multi-select filters, per-category map clusters, collapsible groups, and panel-aware map framing. Place pins stay anchored during pan and remain visible at close zoom. The Django API stores each completed 1.5 km lookup and its ready, empty, or failed state, so repeat views load from the database and never poll indefinitely.
- The lot action panel can open Google Maps driving directions to the selected lot coordinates.
- Links that open a parcel map or lot detail show the shared aerial loading screen immediately.

> Bundled listings, providers, reviews, boundaries, prices, routes, availability, contact details, and media are fictional and unverified. Boundary dimensions are geodesic estimates, not surveys. Administrative outlines are simplified and are not legal boundaries. The role system is a local demo, not authentication.

## What is in the product

| Route | Who it is for | What it does |
| --- | --- | --- |
| `/` | Buyers and staff | Full satellite map with area filters and lot tools. Administrators can quick edit listing information and reshape a plot with draggable map corners |
| `/homepage` | Everyone | Short overview of how developers present sites, buyers review them, and engineers can help prepare site information with Smart Property Solutions |
| `/explore` | Buyers | Backward-compatible route to the same map |
| `/list-property` | Clients and staff | Focused split workspace with the map and approximate lot-boundary drawing on the left and the validated land listing form on the right |
| `/become-a-provider` | Owners, brokers, and developers | Positions the provider as the expert and links to profile setup and listing creation |
| `/property/[id]` | Buyers | Lot-plan imagery, lot size, intended land use, terrain, road access, seller and rating, official area, media, mini map, share and report. Opening a lot shows immediate loading progress |
| `/providers`, `/providers/[id]` | Buyers | Providers ordered by rating; a profile can show an interactive illustrative masterplan, highlighted listings, listing groups, and reviews |
| `/dashboard` | Clients | Provider portal with a left navigation rail, listing status, group and highlight controls, public profile editing, and listing creation |
| `/staff` | Admin and employees | Map and listing split workspace for managing plots and provider assignments, plus review, reports, assisted cases, providers, and activity |

Administrator Quick edit accepts JPEG, PNG, and WebP property images through the Django media endpoint, plus drone-video and gimbal-walkthrough URLs. Development uploads are served from the backend's local `media/` directory. Production uploads use the backend's required S3 storage configuration.

### How ranking works

“Recommended” and “Suggested” order listings by the provider's review rating. Every provider starts from a neutral 3.5 with the weight of three reviews, so a single 5-star review cannot outrank a provider with many strong reviews. Highlighted and staff-reviewed listings get a small boost; reserved and sold listings drop. Flagged and removed reviews do not count. The logic is in `src/lib/listings.ts` and covered by `tests/listings.test.ts`.

### Official area search

`public/data/boundaries/` holds a simplified copy of the PSA / NAMRIA administrative boundaries (17 regions, 88 provinces, 1,642 cities and municipalities, about 4 MB). The homepage uses a separate lightweight region layer that keeps only the region code and name. A listing's region, province, and city are found from its map pins when it is created. Selecting an area filters the list and the markers and draws the outline on the map. Rebuild with:

```bash
scripts/build-boundaries.sh /path/to/boundary-shapefiles   # needs GDAL and Node 22+
```

The source shapefiles are about 1.6 GB and are not in the repository. A literal 1 m simplification still leaves about 80 MB per layer, so the web copy uses about 110 m for cities and 330 m for provinces. Points that fall in a simplification gap use the nearest outline within 15 km and are marked approximate.

The app currently reads the static boundary files. A later backend phase will move administrative
area lookup into PostGIS through Django REST Framework.

### Roles

| Role | How to enter | Can do |
| --- | --- | --- |
| Client | Django email login, with an assigned provider | Manage that provider's listings, groups, and profile |
| Employee | Django email login | Mark listings reviewed, suspend listings, dismiss reports, keep or remove flagged reviews, manage assisted cases, add providers |
| Administrator | Django email login | Everything above, plus restore or delete suspended listings, mark providers staff reviewed, view the activity log |

Email/password login uses Django REST Framework and HTTP-only cookies and is the only way in; the
demo passcode and provider picker have been removed. The frontend mirrors the authenticated role for
navigation, while Django enforces dataset writes. When the backend is offline the app shows a "not
connected" state and does not fall back to sample data.
Reports, assisted cases, and the activity log remain in browser storage. New listings are public
immediately and labeled “not yet reviewed by staff”; “Staff
reviewed” means a staff member looked at the listing, not that ownership, price, or boundaries were
verified.

### Search engine optimization

Listing and provider pages server-render on demand from the live Django backend (`loadServerDataset`, cached for 60s), so crawlers and answer engines (AEO / GEO) see full content without running scripts. Unknown listings, and all listing pages when the backend is unreachable, render the 404 page with a `noindex` tag. Each public page sets a canonical URL and Open Graph tags, and carries schema.org JSON-LD: listings emit a `Product` with `Offer`, a `Place` with coordinates and address, the seller `Organization` with its aggregate rating, a breadcrumb trail, and a generated `FAQPage`; providers and the homepage emit matching graphs (`src/lib/seo.ts`, `src/components/seo/json-ld.tsx`). `src/app/sitemap.ts`, `robots.ts`, and `manifest.ts` expose `/sitemap.xml`, `/robots.txt`, and the web manifest. Set `NEXT_PUBLIC_SITE_URL` to the production origin (no trailing slash) so canonical URLs, Open Graph, and the sitemap use the real domain; it defaults to `http://localhost:3000`.

## Requirements

- Node.js 22+
- npm 10+
- Internet access for Esri tiles and optional remote media

The interface uses the MIT-licensed Phosphor icon family. React surfaces import tree-shakable SVG components from `@phosphor-icons/react`; the imperative MapLibre explorer uses the regular weight from `@phosphor-icons/web`. Both packages are installed by `npm install` and should be updated together with the normal dependency review and verification commands below.

Reusable buttons, loaders, and skeletons use Mantine. Its theme is set in `src/components/ui/app-ui.tsx`, while product colors and motion stay in `src/styles/`. Update `@mantine/core` and `@mantine/hooks` together, then run the full checks below.

The homepage hero uses the generated aerial land image at `public/images/hero-open-lots.webp` under a dark indigo overlay. The explorer shows an animated loading screen until the dataset, area list, and first map render are ready. Property links use the same aerial treatment and progress bar while the lot detail route opens.

Error pages share that hero treatment. `src/components/layout/error-scene.tsx` is the branded surface (large code number, short message, a Back to homepage and an Explore lots action); `app/not-found.tsx` handles unmatched URLs (404), `app/error.tsx` handles runtime errors in a page (500, with Try again), and `app/global-error.tsx` is the self-contained fallback for a root-layout failure.

## Development

```bash
npm install
cp .env.example .env.local
npm run dev
```

The app runs at `http://localhost:3000` and talks only to the Django backend at
`NEXT_PUBLIC_API_URL` (default `http://localhost:8000`), which must be running, migrated, and seeded.
When the backend is unreachable the app shows a "not connected" state; it ships no sample data as
live content. `public/data/data.json` is a seed fixture for the backend (`make seed-local`), not
runtime data. For offline frontend work without the backend, set `NEXT_PUBLIC_USE_LOCAL_DATA=true` to
use an empty browser-local store (development only).

After the backend setup below, run both local servers with one command:

```bash
npm run dev:full
```

```bash
npm run typecheck
npm run lint
npm test
npm run build
npm start
```

## Structure

```text
src/
├── app/                      # App Router routes (thin: metadata + composition)
├── components/               # React UI by feature: layout, listings, home, providers,
│                             #   property, dashboard, staff, explorer (markup)
├── hooks/                    # useDataset, useSession, useBoundaryIndex
├── lib/                      # Framework-free logic
│   ├── types.ts, validation.ts, store.ts, listings.ts
│   ├── session.ts, local-records.ts, share.ts, brand.ts, seed.ts
│   ├── geo/boundaries.ts     # point lookup over the boundary files
│   ├── django-auth.ts         # DRF email/password and cookie-session client
│   └── repositories/         # Django API adapter + opt-in local dev store
├── explorer/                 # Imperative MapLibre explorer (map, workspace, media)
├── styles/                   # tokens.css, components.css, layout.css, site.css
public/data/data.json         # Fictional seed
public/data/boundaries/       # Generated boundary index
scripts/                      # Boundary build and database load
tests/                        # Vitest suites
.claude/skills/               # Shared agent workflows
```

`@/` resolves to `src/`. `PropertyStore` is the only data mutation boundary: React components reach it through `useDataset()`, the explorer through `src/explorer/main.ts`. The map explorer stays imperative behind one client component because MapLibre needs browser APIs; it attaches once per page load, so links into and out of the map are full navigations.

MapLibre 6 loads `public/maplibre-gl-worker.mjs` from the same origin because Next.js does not reliably emit MapLibre's module worker URL. The file is the unmodified worker distributed with the pinned `maplibre-gl` dependency; refresh it from `node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs` whenever MapLibre is upgraded.

### Working with coding agents

`AGENTS.md` (root and one per major folder) is the single source of instructions for Claude Code, Codex / GPT, and other agents. Each `CLAUDE.md` only imports the `AGENTS.md` beside it. Shared workflows are in `.claude/skills/` (`verify`, `add-feature`, `seed-data`, `boundaries`, `design-review`, `improve`); Claude Code loads them automatically and other agents can read the `SKILL.md` files directly.

## Django API setup

The sibling `real-estate-map-explorer-backend` project implements the Stage 1 Django REST Framework
dataset contract. Prepare its local SQLite database and fictional accounts once:

```bash
cd ../real-estate-map-explorer-backend
uv sync
make migrate
make seed-local
```

The repeatable `make seed-local` command migrates the frontend dummy dataset, including coordinates
and polygons, and prepares these local-only accounts. All use password `LocalDemo123!`:

- `admin@example.test`
- `staff@example.test`
- `provider@example.test` (assigned to `provider-coastal`)

Return to this repository and set:

```dotenv
NEXT_PUBLIC_API_URL=http://localhost:8000
NEXT_PUBLIC_APP_MODE=development
```

The app loads and saves through DRF. If the backend is unavailable or rejects a write, the UI
reports a "not connected" state instead of writing fictional data anywhere.
Google and Facebook login are not part of the active frontend.

Email login at `/login` creates the secure Django cookie session and sends administrators and
employees to `/staff`. The staff console restores that server session after a refresh or in a new
tab, and its sign-out action clears both the Django session and the mirrored browser UI role. Once
signed in, the site header replaces Login and Become a Provider with the authenticated profile name
and a link to that account's dashboard or staff console.

For deployment, set `NEXT_PUBLIC_APP_MODE=production` together with a working `NEXT_PUBLIC_API_URL`. The app never ships fictional data as live content in any mode, never falls back to browser seed data, and uses Django email login only. If the backend is missing or unavailable, the interface shows a "not connected" or empty state (and detail pages 404) instead of sample records. See [`docs/architecture-connectivity.md`](docs/architecture-connectivity.md) for the full connectivity, caching, and background-route design.

Detailed documentation (see the [`docs/` index](docs/README.md) for the full list):

- [`docs/API.md`](docs/API.md): endpoints, cookies, CORS, errors, and fallback behavior.
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md): runtime, data flow, and trust boundaries.
- [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md): production setup, verification, operations, and rollback.
- [`docs/MIGRATION_DJANGO_DRF.md`](docs/MIGRATION_DJANGO_DRF.md): completed and remaining migration work.

## Deployment

Run `npm run build` and deploy to a Node-compatible Next.js platform such as Vercel. Configure
`NEXT_PUBLIC_API_URL` and `NEXT_PUBLIC_SITE_URL` in the deployment environment. `npm start` serves
the production build.

Before publishing real inventory, connect every UI permission to Django roles, normalize the domain
tables, add server-side reports and audit history, automate backups, provide approved media storage,
and establish a listing-verification workflow.

See `docs/ARCHITECTURE.md` for trust boundaries and fallback behavior.

## Business planning

The commercial plan starts with a supply-first launch in one Philippine province and prioritizes affordable, underrepresented property inventory. These documents are planning artifacts; they do not imply that the current fictional demo data or local admin workflow is ready for real transactions.

- [`docs/BUSINESS_PLAN.md`](docs/BUSINESS_PLAN.md) — market position, customer groups, business model, trust model, and expansion rules
- [`docs/PRICING_AND_OFFERS.md`](docs/PRICING_AND_OFFERS.md) — proposed B2C and B2B packages, launch offers, and pricing validation
- [`docs/GROWTH_ROADMAP.md`](docs/GROWTH_ROADMAP.md) — execution plan from the first user to 100 registered users and later provincial expansion
- [`docs/METRICS_AND_OPERATIONS.md`](docs/METRICS_AND_OPERATIONS.md) — metric definitions, funnel, service standards, data requirements, and operating scorecards
