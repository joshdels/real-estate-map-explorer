import "server-only";
import type { Dataset } from "@/lib/types";
import { validateDataset } from "@/lib/validation";

/**
 * Loads the live dataset from the Django backend for server rendering (listing
 * and provider pages, sitemap, structured data). The dataset `GET` is public,
 * so no credentials are needed. Returns `null` when the backend is not
 * configured or cannot be reached: callers then render a 404 or an empty
 * sitemap rather than fictional sample data.
 *
 * Responses are cached briefly by the Next.js data cache so repeated renders
 * do not hammer the backend; this is the server-side layer of the cache
 * documented in docs/architecture-connectivity.md.
 */
export async function loadServerDataset(): Promise<Dataset | null> {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "");
  if (!apiUrl) return null;
  try {
    const response = await fetch(`${apiUrl}/api/v1/dataset`, {
      next: { revalidate: 60 },
    });
    if (!response.ok) return null;
    return validateDataset(await response.json());
  } catch {
    return null;
  }
}
