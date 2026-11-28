import Link from "next/link";
import {
  ArrowRight,
  Check,
  Compass,
  CursorClick,
  MapPin,
  MapTrifold,
  Path,
  Scales,
  Storefront,
  UsersThree,
  Warning,
  XCircle,
} from "@phosphor-icons/react/dist/ssr";
import { brand } from "@/lib/brand";
import { RegionMapSelector } from "@/components/home/region-map-selector";

const problemIcons = [Warning, CursorClick, Path];
const stepIcons = [MapPin, CursorClick, Storefront];
const benefitIcons = [MapTrifold, Scales, UsersThree];

export function HomePage() {
  const { home } = brand;
  return (
    <>
      {/* 1. Character: the land buyer and seller, and what they want. */}
      <section className="home-hero" aria-labelledby="hero-title">
        <div className="home-wrap home-hero-inner">
          <p className="home-eyebrow">{home.heroKicker}</p>
          <h1 id="hero-title">{home.heroTitle}</h1>
          <p className="home-hero-lead">{home.heroLead}</p>
          <div className="home-actions">
            {/* Plain anchor: the map explorer attaches on a full navigation. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a className="primary-action" href="/">Open the map <ArrowRight aria-hidden="true" /></a>
            <Link className="secondary-action secondary-action-light" href="/become-a-provider">List your land</Link>
          </div>
          <ul className="home-proof">
            {home.proof.map((line) => (
              <li key={line}><Check aria-hidden="true" />{line}</li>
            ))}
          </ul>
        </div>
      </section>

      {/* 2. Problem. */}
      <section className="home-section" aria-labelledby="problem-title">
        <div className="home-wrap">
          <header className="home-head">
            <p className="section-kicker">{home.problemKicker}</p>
            <h2 id="problem-title">{home.problemTitle}</h2>
            <p>{home.problemLead}</p>
          </header>
          <div className="home-grid">
            {home.problems.map((item, index) => {
              const Icon = problemIcons[index] ?? Warning;
              return (
                <article className="home-card" key={item.title}>
                  <span className="home-card-icon" aria-hidden="true"><Icon /></span>
                  <h3>{item.title}</h3>
                  <p>{item.body}</p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* 3. Guide: empathy and authority. */}
      <section className="home-section home-guide" aria-labelledby="guide-title">
        <div className="home-wrap home-guide-inner">
          <span className="home-guide-icon" aria-hidden="true"><Compass /></span>
          <p className="section-kicker home-kicker-light">{home.guideKicker}</p>
          <h2 id="guide-title">{home.guideTitle}</h2>
          <p>{home.guideLead}</p>
          <div className="home-actions">
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a className="primary-action" href="/">Open the map <ArrowRight aria-hidden="true" /></a>
          </div>
        </div>
      </section>

      {/* 4. Plan. */}
      <section className="home-section home-section-tint" aria-labelledby="steps-title">
        <div className="home-wrap">
          <header className="home-head">
            <p className="section-kicker">{home.stepsKicker}</p>
            <h2 id="steps-title">{home.stepsTitle}</h2>
          </header>
          <ol className="home-steps">
            {home.steps.map((item, index) => {
              const Icon = stepIcons[index] ?? MapPin;
              return (
                <li className="home-step" key={item.title}>
                  <span className="home-step-number" aria-hidden="true">{index + 1}</span>
                  <span className="home-step-icon" aria-hidden="true"><Icon /></span>
                  <h3>{item.title}</h3>
                  <p>{item.body}</p>
                </li>
              );
            })}
          </ol>
          <div className="home-actions home-steps-cta">
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a className="primary-action" href="/">Start with the map <ArrowRight aria-hidden="true" /></a>
            <Link className="secondary-action" href="/become-a-provider">List your land</Link>
          </div>
        </div>
      </section>

      {/* 5. Call to action: explore the map directly. */}
      <div className="home-section">
        <div className="home-wrap">
          <RegionMapSelector />
        </div>
      </div>

      {/* 6. Stakes: the failure the guide helps you avoid. */}
      <section className="home-section home-section-tint" aria-labelledby="stakes-title">
        <div className="home-wrap">
          <header className="home-head">
            <p className="section-kicker">{home.stakesKicker}</p>
            <h2 id="stakes-title">{home.stakesTitle}</h2>
            <p>{home.stakesLead}</p>
          </header>
          <ul className="home-stakes">
            {home.stakes.map((item) => (
              <li className="home-stake" key={item.title}>
                <span className="home-stake-icon" aria-hidden="true"><XCircle /></span>
                <div>
                  <h3>{item.title}</h3>
                  <p>{item.body}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* 7. Success: the transformation. */}
      <section className="home-section" aria-labelledby="benefits-title">
        <div className="home-wrap">
          <header className="home-head">
            <p className="section-kicker">{home.successKicker}</p>
            <h2 id="benefits-title">{home.benefitsTitle}</h2>
          </header>
          <div className="home-grid">
            {home.benefits.map((item, index) => {
              const Icon = benefitIcons[index] ?? MapTrifold;
              return (
                <article className="home-card" key={item.title}>
                  <span className="home-card-icon" aria-hidden="true"><Icon /></span>
                  <h3>{item.title}</h3>
                  <p>{item.body}</p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      <section className="home-section" aria-labelledby="cta-title">
        <div className="home-wrap home-cta">
          <h2 id="cta-title" className="sr-only">Get started</h2>
          <article className="home-cta-card">
            <div>
              <h3>{home.buyerCtaTitle}</h3>
              <p>{home.buyerCtaLead}</p>
            </div>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a className="primary-action" href="/">Open the map <ArrowRight aria-hidden="true" /></a>
          </article>
          <article className="home-cta-card home-cta-card-dark">
            <div>
              <h3>{home.sellerCtaTitle}</h3>
              <p>{home.sellerCtaLead}</p>
            </div>
            <Link className="primary-action" href="/become-a-provider">List your land <ArrowRight aria-hidden="true" /></Link>
          </article>
        </div>
      </section>
    </>
  );
}
