import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProviderProfile } from "@/components/providers/providers";
import { SiteFooter, SiteHeader } from "@/components/layout/site-chrome";
import { JsonLd } from "@/components/seo/json-ld";
import { brand } from "@/lib/brand";
import { isPublic } from "@/lib/listings";
import { loadServerDataset } from "@/lib/server-dataset";
import { absoluteUrl, providerGraph } from "@/lib/seo";

type Params = { params: Promise<{ id: string }> };

async function findProvider(id: string) {
  const dataset = await loadServerDataset();
  const provider = dataset?.providers.find((item) => item.id === id);
  if (!provider) return null;
  const listings = dataset!.properties.filter(
    (item) => item.providerId === provider.id && isPublic(item),
  );
  return { provider, listings, reviews: dataset!.reviews };
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { id } = await params;
  const found = await findProvider(id);
  if (!found) return { title: "Provider", robots: { index: false, follow: true } };
  const { provider } = found;
  const title = `${provider.name} — ${brand.name}`;
  const description =
    provider.tagline ||
    `${provider.name} lists land for sale on ${brand.name}. Browse their lots and reviews.`;
  const url = absoluteUrl(`/providers/${provider.id}`);
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, type: "profile", siteName: brand.name },
    twitter: { card: "summary", title, description },
  };
}

export default async function ProviderPage({ params }: Params) {
  const { id } = await params;
  const found = await findProvider(id);
  if (!found) notFound();
  const { provider, listings, reviews } = found;
  return (
    <div className="page-shell">
      <JsonLd data={providerGraph(provider, listings, reviews)} />
      <SiteHeader current="providers" />
      <main id="main"><ProviderProfile id={id} /></main>
      <SiteFooter />
    </div>
  );
}
