export type NavigationLoadingTarget = "lot" | "map";

/** Routes that should show immediate full-screen navigation feedback. */
export function navigationLoadingTarget(
  pathname: string,
  linkLabel = "",
): NavigationLoadingTarget | null {
  if (pathname.startsWith("/property/")) return "lot";
  if (pathname === "/" || pathname === "/explore") return "map";
  if (linkLabel.trim().toLocaleLowerCase().includes("view parcels")) return "map";
  return null;
}
