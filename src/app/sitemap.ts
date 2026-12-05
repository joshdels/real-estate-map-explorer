import type { MetadataRoute } from "next";
import { isPublic } from "@/lib/listings";
import { loadServerDataset } from "@/lib/server-dataset";
import { absoluteUrl } from "@/lib/seo";

/**
 * Lists every public, indexable URL for crawlers. Listing and provider URLs are
 * read from the live backend dataset, the same source the pages render from. If
 * the backend is unreachable the sitemap still lists the core pages. Private
 * surfaces (dashboard, staff, list-property, login) are excluded and also
 * blocked in robots.ts.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const dataset = await loadServerDataset();

  const core: MetadataRoute.Sitemap = [
    { url: absoluteUrl("/"), lastModified: now, changeFrequency: "daily", priority: 1 },
    { url: absoluteUrl("/homepage"), lastModified: now, changeFrequency: "monthly", priority: 0.7 },
    { url: absoluteUrl("/providers"), lastModified: now, changeFrequency: "weekly", priority: 0.7 },
    { url: absoluteUrl("/become-a-provider"), lastModified: now, changeFrequency: "monthly", priority: 0.5 },
    { url: absoluteUrl("/privacy"), lastModified: now, changeFrequency: "yearly", priority: 0.2 },
    { url: absoluteUrl("/terms"), lastModified: now, changeFrequency: "yearly", priority: 0.2 },
  ];

  const listings: MetadataRoute.Sitemap = (dataset?.properties ?? [])
    .filter(isPublic)
    .map((property) => ({
      url: absoluteUrl(`/property/${property.id}`),
      lastModified: property.createdAt ? new Date(property.createdAt) : now,
      changeFrequency: "weekly",
      priority: 0.8,
    }));

  const providers: MetadataRoute.Sitemap = (dataset?.providers ?? []).map((provider) => ({
    url: absoluteUrl(`/providers/${provider.id}`),
    lastModified: now,
    changeFrequency: "weekly",
    priority: 0.6,
  }));

  return [...core, ...listings, ...providers];
}
