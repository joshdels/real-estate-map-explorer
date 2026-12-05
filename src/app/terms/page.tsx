import type { Metadata } from "next";
import { LegalPage, LegalSection } from "@/components/legal/legal-page";
import { SiteFooter, SiteHeader } from "@/components/layout/site-chrome";
import { brand } from "@/lib/brand";

export const metadata: Metadata = {
  title: `Terms and Conditions | ${brand.name}`,
  description: `Terms for using ${brand.name}, its property listings, maps, and seller tools.`,
  alternates: { canonical: "/terms" },
};

export default function TermsPage() {
  return (
    <div className="page-shell">
      <SiteHeader />
      <main id="main">
        <LegalPage
          title="Terms and Conditions"
          updated="December 4, 2026"
          intro={`These terms apply when you use ${brand.name}, including its land listings, maps, provider profiles, and listing tools.`}
        >
          <LegalSection number={1} title="Using the service">
            <p>By accessing or using the service, you agree to these terms. If you do not agree, do not use the service.</p>
          </LegalSection>
          <LegalSection number={2} title="What the service provides">
            <p>The service helps buyers explore land and helps owners, brokers, and developers present land for sale. It provides listing, map, comparison, media, and provider tools. It does not act as a property owner, broker, surveyor, lawyer, lender, or government land-record authority.</p>
          </LegalSection>
          <LegalSection number={3} title="Accounts and access">
            <p>You are responsible for information submitted through your account and for keeping your access secure. You must not use another person&apos;s account or misrepresent your identity, role, authority, or relationship to a property.</p>
          </LegalSection>
          <LegalSection number={4} title="Listings and seller content">
            <p>Sellers are responsible for having the right to publish each listing and its text, price, location, boundary, photos, videos, plans, and contact information. Listing information must be lawful, accurate to the seller&apos;s knowledge, and kept current.</p>
            <p>By submitting content, you allow the service to store, display, format, and distribute it as needed to operate and promote the listing. You keep ownership of your original content.</p>
          </LegalSection>
          <LegalSection number={5} title="Buyer checks">
            <p>Buyers must independently confirm ownership, title status, price, taxes, restrictions, access, utilities, zoning, measurements, and other material facts before paying money, signing documents, or visiting a property.</p>
          </LegalSection>
          <LegalSection number={6} title="Maps, routes, and boundaries">
            <p>Map locations, routes, travel information, imagery, lot outlines, edge lengths, areas, and administrative boundaries may be approximate, incomplete, or affected by source data and map processing.</p>
            <p>Nothing shown on the map is a title, cadastral record, relocation survey, engineering plan, navigation instruction, ownership record, or legal boundary. Confirm critical information with the proper government office and an authorized professional.</p>
          </LegalSection>
          <LegalSection number={7} title="Prohibited use">
            <p>You must not submit unlawful or deceptive listings, impersonate another person, collect personal information without authority, interfere with the service, bypass access controls, upload harmful code, scrape the service at disruptive scale, or use the service to commit fraud.</p>
          </LegalSection>
          <LegalSection number={8} title="Reviews, reports, and moderation">
            <p>Reviews and reports must be honest and related to the listing or provider. We may review, limit, suspend, correct, or remove content or access when needed to protect users, comply with law, or enforce these terms.</p>
          </LegalSection>
          <LegalSection number={9} title="Third-party services">
            <p>The service may rely on map imagery, geographic data, hosting, embedded media, directions, and external websites supplied by third parties. Their availability and handling of information are governed by their own terms and policies.</p>
          </LegalSection>
          <LegalSection number={10} title="Service availability">
            <p>We may change, pause, or discontinue features, listings, maps, or accounts. We do not guarantee uninterrupted access or that every listing will remain available.</p>
          </LegalSection>
          <LegalSection number={11} title="Intellectual property">
            <p>The service design, software, brand, and original materials belong to their respective owners and are protected by applicable law. Third-party maps, imagery, logos, and listing content remain subject to their owners&apos; rights.</p>
          </LegalSection>
          <LegalSection number={12} title="Liability">
            <p>To the extent allowed by law, the service is not responsible for losses caused by reliance on listing content, map information, routes, third-party services, communications between users, or transactions arranged outside the service.</p>
          </LegalSection>
          <LegalSection number={13} title="Applicable law">
            <p>These terms are governed by the laws of the Republic of the Philippines. Rights that cannot legally be waived remain unaffected.</p>
          </LegalSection>
          <LegalSection number={14} title="Changes to these terms">
            <p>These terms may be updated as the service changes. The latest version and update date will be published on this page.</p>
          </LegalSection>
        </LegalPage>
      </main>
      <SiteFooter />
    </div>
  );
}
