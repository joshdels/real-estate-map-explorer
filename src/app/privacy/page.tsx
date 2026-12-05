import type { Metadata } from "next";
import { LegalPage, LegalSection } from "@/components/legal/legal-page";
import { SiteFooter, SiteHeader } from "@/components/layout/site-chrome";
import { brand } from "@/lib/brand";

export const metadata: Metadata = {
  title: `Privacy Policy | ${brand.name}`,
  description: `How ${brand.name} handles account, listing, device, and map information.`,
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
  return (
    <div className="page-shell">
      <SiteHeader />
      <main id="main">
        <LegalPage
          title="Privacy Policy"
          updated="December 4, 2026"
          intro={`This policy explains how ${brand.name} handles information when you browse land, create a provider profile, publish a listing, or use account and staff tools.`}
        >
          <LegalSection number={1} title="Information you provide">
            <p>We may receive your name, email address, account role, provider profile, listing details, property location, lot boundary, photos, videos, reviews, reports, and other information you choose to submit.</p>
          </LegalSection>
          <LegalSection number={2} title="Public listing information">
            <p>Published listings and provider profiles are intended to be public. Do not include private identification documents, passwords, financial account details, or personal information that is not needed for a public property listing.</p>
          </LegalSection>
          <LegalSection number={3} title="Account and technical information">
            <p>Account services may process login status, user role, session information, and security records. Hosting and network providers may also process technical information such as IP address, browser type, device type, request time, and pages visited.</p>
          </LegalSection>
          <LegalSection number={4} title="Browser storage">
            <p>Some preferences, activity records, reports, and unfinished work may be stored in your browser. Clearing site data or changing devices may remove information that has not been saved to the service.</p>
          </LegalSection>
          <LegalSection number={5} title="How information is used">
            <p>Information is used to operate accounts, display and manage listings, provide maps and search, support moderation, respond to reports, protect the service, diagnose problems, and improve reliability and usability.</p>
          </LegalSection>
          <LegalSection number={6} title="Location and map information">
            <p>Property coordinates, drawn lot boundaries, routes, destinations, and media points are used to display land on the map. When published as part of a listing, this information can be viewed by anyone.</p>
          </LegalSection>
          <LegalSection number={7} title="Sharing and service providers">
            <p>We do not sell personal information. Information may be handled by service providers that support authentication, hosting, storage, email, maps, imagery, directions, security, or maintenance. Information may also be disclosed when required by law or lawful process.</p>
          </LegalSection>
          <LegalSection number={8} title="Third-party maps and links">
            <p>The service may load imagery or data from Esri, OpenStreetMap, government boundary sources, embedded media providers, and external websites. Those services apply their own privacy policies to information they receive.</p>
          </LegalSection>
          <LegalSection number={9} title="Security">
            <p>Reasonable administrative and technical measures are used to protect information. No internet transmission, browser storage, or electronic system can be guaranteed completely secure.</p>
          </LegalSection>
          <LegalSection number={10} title="Retention">
            <p>Information may be kept while an account or listing is active and for as long as reasonably needed for operations, safety, dispute handling, legal obligations, and business records. Browser-only information remains until it is cleared or expires.</p>
          </LegalSection>
          <LegalSection number={11} title="Your choices and rights">
            <p>You may request access to or correction or deletion of personal information, subject to account verification and applicable legal limits. Users in the Philippines may have rights under the Data Privacy Act of 2012 and its implementing rules.</p>
          </LegalSection>
          <LegalSection number={12} title="Policy updates">
            <p>This policy may be updated as the service changes. The latest version and update date will be published on this page.</p>
          </LegalSection>
        </LegalPage>
      </main>
      <SiteFooter />
    </div>
  );
}
