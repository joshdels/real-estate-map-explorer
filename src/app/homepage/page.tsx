import type { Metadata } from "next";
import { HomePage } from "@/components/home/home-page";
import { SiteFooter, SiteHeader } from "@/components/layout/site-chrome";
import { ScrollTop } from "@/components/layout/scroll-top";
import { brand } from "@/lib/brand";

export const metadata: Metadata = {
  title: `How it works | ${brand.name}`,
  description: "See how to find land on the map or add land for buyers to view.",
  alternates: { canonical: "/homepage" },
};

export default function Homepage() {
  return (
    <div className="page-shell">
      <SiteHeader current="home" overHero />
      <main id="main"><HomePage /></main>
      <ScrollTop />
      <SiteFooter />
    </div>
  );
}
