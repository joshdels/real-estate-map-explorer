import Link from "next/link";
import {
  ArrowRight,
  Compass,
  CursorClick,
  MapPin,
  MapTrifold,
  Path,
  Scales,
  Storefront,
  UsersThree,
  Warning,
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
      <section className="home-hero" aria-labelledby="hero-title">
        <div className="home-wrap home-hero-inner">
          <p className="home-eyebrow">{brand.tagline}</p>
          <h1 id="hero-title">{home.heroTitle}</h1>
          <p className="home-hero-lead">{home.heroLead}</p>
          <div className="home-actions">
            {/* Plain anchor: the map explorer attaches on a full navigation. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a className="primary-action" href="/">Open the map <ArrowRight aria-hidden="true" /></a>
            <Link className="secondary-action secondary-action-light" href="/become-a-provider">List your land</Link>
          </div>
        </div>
      </section>

      <section className="home-section" aria-labelledby="problem-title">
        <div className="home-wrap">
          <header className="home-head">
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

      <section className="home-section home-guide" aria-labelledby="guide-title">
        <div className="home-wrap home-guide-inner">
          <span className="home-guide-icon" aria-hidden="true"><Compass /></span>
          <h2 id="guide-title">{home.guideTitle}</h2>
          <p>{home.guideLead}</p>
          <div className="home-actions">
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a className="primary-action" href="/">Open the map <ArrowRight aria-hidden="true" /></a>
          </div>
        </div>
      </section>

      <section className="home-section" aria-labelledby="steps-title">
        <div className="home-wrap">
          <header className="home-head">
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
        </div>
      </section>

      <div className="home-section">
        <div className="home-wrap">
          <RegionMapSelector />
        </div>
      </div>

      <section className="home-section" aria-labelledby="benefits-title">
        <div className="home-wrap">
          <header className="home-head">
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
            <a className="primary-action" href="/">Open the map</a>
          </article>
          <article className="home-cta-card home-cta-card-dark">
            <div>
              <h3>{home.sellerCtaTitle}</h3>
              <p>{home.sellerCtaLead}</p>
            </div>
            <Link className="primary-action" href="/become-a-provider">List your land</Link>
          </article>
        </div>
      </section>
    </>
  );
}
