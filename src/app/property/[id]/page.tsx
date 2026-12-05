import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SiteFooter, SiteHeader } from "@/components/layout/site-chrome";
import { JsonLd } from "@/components/seo/json-ld";
import { brand } from "@/lib/brand";
import { formatPrice, isPublic, providerRatings } from "@/lib/listings";
import { loadServerDataset } from "@/lib/server-dataset";
import { SITE_URL, listingGraph } from "@/lib/seo";
import { PropertyView } from "@/components/property/property-view";

type Params = { params: Promise<{ id: string }> };

async function findProperty(id: string) {
  const dataset = await loadServerDataset();
  const property = dataset?.properties.find((item) => item.id === id && isPublic(item));
  if (!property) return null;
  const provider = property.providerId
    ? dataset!.providers.find((item) => item.id === property.providerId)
    : undefined;
  const rating = provider
    ? providerRatings(dataset!.reviews).get(provider.id)
    : undefined;
  return { property, provider, rating };
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { id } = await params;
  const found = await findProperty(id);
  // Unknown or backend-unreachable listings have no crawlable content.
  if (!found)
    return { title: `Lot listing — ${brand.name}`, robots: { index: false, follow: true } };
  const { property } = found;
  const title = `${property.title} — ${formatPrice(property)} | ${brand.name}`;
  const description =
    property.description ||
    `${property.area} ${property.status} lot for sale at ${property.address}.`;
  const image = property.media?.images?.[0]?.url;
  const url = `${SITE_URL}/property/${property.id}`;
  return {
    metadataBase: new URL(SITE_URL),
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      title,
      description,
      url,
      type: "website",
      siteName: brand.name,
      images: image ? [{ url: image, alt: property.title }] : undefined,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: image ? [image] : undefined,
    },
  };
}

export default async function PropertyPage({ params }: Params) {
  const { id } = await params;
  const found = await findProperty(id);
  if (!found) notFound();
  const { property, provider, rating } = found;
  return (
    <div className="page-shell">
      <JsonLd data={listingGraph(property, provider, rating)} />
      <SiteHeader />
      <main className="detail-page" id="top">
        <div className="detail-backbar">
          {/* Full navigation is required because the map attaches once per page load. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a className="detail-back" href="/">
            <i className="ph ph-arrow-left" aria-hidden="true" /> All lots
          </a>
        </div>
        <PropertyView id={id} />
      </main>
      <SiteFooter />
    </div>
  );
}
