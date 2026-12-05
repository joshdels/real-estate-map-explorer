import type { ReactNode } from "react";

export function LegalPage({
  title,
  updated,
  intro,
  children,
}: {
  title: string;
  updated: string;
  intro: string;
  children: ReactNode;
}) {
  return (
    <article className="legal-page">
      <header className="legal-page-head">
        <h1>{title}</h1>
        <p>{intro}</p>
        <p className="legal-updated">Last updated {updated}</p>
      </header>
      <div className="legal-content">{children}</div>
    </article>
  );
}

export function LegalSection({
  number,
  title,
  children,
}: {
  number: number;
  title: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={`legal-section-${number}`}>
      <h2 id={`legal-section-${number}`}>{number}. {title}</h2>
      {children}
    </section>
  );
}
