/**
 * The product always treats the Django backend as the source of truth. In
 * development a local escape-hatch repository can be enabled explicitly (see
 * `isLocalEscapeHatch`); it is never the default, and no fictional sample data
 * is shipped as live content.
 */
export const isProductionMode = process.env.NEXT_PUBLIC_APP_MODE === "production";

/**
 * Opt-in only. Set `NEXT_PUBLIC_USE_LOCAL_DATA=true` during development to work
 * against browser-local storage instead of the backend. Ignored in production.
 */
export const isLocalEscapeHatch =
  !isProductionMode && process.env.NEXT_PUBLIC_USE_LOCAL_DATA === "true";
