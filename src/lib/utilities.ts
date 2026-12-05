// Shared utility-category metadata for the admin editor and the buyer display.
// Keep icon names to the regular Phosphor catalog (see AGENTS.md icon rules).

export const UTILITY_CATEGORIES = [
  "Electricity",
  "Water",
  "Internet and mobile",
  "Road access",
] as const;

const UTILITY_ICONS: Record<string, string> = {
  Electricity: "lightning",
  Water: "drop",
  "Internet and mobile": "wifi-high",
  "Road access": "road-horizon",
};

/** A regular Phosphor icon name for a utility category, with a neutral fallback. */
export function utilityIcon(category: string): string {
  return UTILITY_ICONS[category] ?? "check-circle";
}

/** Split a stored comma-joined utility value into trimmed, de-duplicated items, A-Z. */
export function utilityValues(value: string | string[] | undefined): string[] {
  const list = Array.isArray(value) ? value : String(value ?? "").split(",");
  return sortUtilities(list.map((item) => item.trim()).filter(Boolean));
}

/** De-duplicate case-insensitively (keeping first spelling) and sort A-Z. */
export function sortUtilities(items: string[]): string[] {
  const seen = new Map<string, string>();
  for (const item of items) {
    const key = item.toLowerCase();
    if (item && !seen.has(key)) seen.set(key, item);
  }
  return [...seen.values()].sort((a, b) =>
    a.localeCompare(b, undefined, { sensitivity: "base" }),
  );
}
