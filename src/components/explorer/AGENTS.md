# AGENTS.md — `src/components/explorer/`

Adds to the root, `src/`, and `src/components/` instructions.

## Listing photos and 360 views

- Each photo is `{ url, title, order }`. Sort by `order`; the first photo is the cover. Show its short title with the photo and use it as alt text.
- Each 360 view is `{ id, coordinates: [latitude, longitude], url, title }`. Show it as a small circular map point only after the buyer presses the visible **360 views** toggle.
- Editors add 360 views by pressing **Add 360 view on map** and clicking the map. Each click creates a draggable white circle and a separate title/link row. Support multiple points; never ask editors to type coordinates into a textarea.
- Hide 360 points when the lot selection closes or changes. Pressing a point opens its embedded 360 viewer. Never show the raw link to buyers.
- Use plain labels: **Add photos**, **Photo title**, **Display order**, **360 views**, **Drone video**, and **Walkthrough**. Do not use “gimbal”, “panorama URL”, “asset”, or other production terms in interface copy.
- Keep photo upload controls styled and show saved photos in their stored order. Do not leave the raw browser file control as the finished design.
- Use card-based **Manage photos** and **Manage 360 views** editors. Photo cards show a preview, editable name, move up/down, and remove. Do not use a title/order textarea.
- Map overlays belong to `src/explorer/map-controller.ts`. Markup IDs and their imperative consumers must change together.
- Keep the map zoom control, but do not show the compass or a separate north marker.
