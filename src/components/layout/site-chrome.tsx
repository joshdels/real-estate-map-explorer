"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { List, UserCircle, X } from "@phosphor-icons/react";
import { brand } from "@/lib/brand";
import { BrandMark } from "@/components/layout/brand-mark";
import { clearSession, setSession } from "@/lib/session";
import {
  getCurrentUser,
  logoutFromDjango,
  sessionFromDjangoUser,
} from "@/lib/django-auth";
import { useSession } from "@/hooks/use-session";

// Links to /explore are plain anchors on purpose: the map explorer attaches
// its behavior once per page load, so it must be entered with a full navigation.

export function SiteHeader({
  current,
  overHero = false,
}: {
  current?: "home" | "providers" | "dashboard" | "staff";
  /** On pages with a dark hero, the header floats transparently over it until
      the hero is scrolled past, then becomes the solid sticky bar. */
  overHero?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [pastHero, setPastHero] = useState(false);
  const [overHeroScrolled, setOverHeroScrolled] = useState(false);
  const menuId = useId();
  const navRef = useRef<HTMLElement>(null);
  const [session, refreshSession] = useSession();
  // Staff roles land on the staff console; clients on their dashboard.
  const home = session ? (session.role === "client" ? "/dashboard" : "/staff") : null;

  useEffect(() => {
    let active = true;
    void getCurrentUser()
      .then((user) => {
        if (!active || !user) return;
        setSession(sessionFromDjangoUser(user));
        refreshSession();
      })
      .catch(() => {
        // Public navigation remains available while the development API is offline.
      });
    return () => {
      active = false;
    };
  }, [refreshSession]);

  const signOut = async () => {
    if (process.env.NEXT_PUBLIC_API_URL) {
      try {
        await logoutFromDjango();
      } catch {
        // Clear the local view of the session even if the development API is offline.
      }
    }
    clearSession();
    refreshSession();
    setOpen(false);
  };

  // Over a hero, stay transparent until the hero's bottom edge passes under the
  // header, then flip to the solid bar. Measure the hero so the flip lands
  // exactly where the hero ends, not at a guessed scroll distance.
  useEffect(() => {
    if (!overHero) return;
    const headerH = 69;
    const onScroll = () => {
      const hero = document.querySelector<HTMLElement>(".home-hero");
      const bottom = hero
        ? hero.getBoundingClientRect().bottom
        : window.innerHeight - window.scrollY;
      setPastHero(bottom <= headerH);
      setOverHeroScrolled(window.scrollY > 24 && bottom > headerH);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [overHero]);

  // Close the dropdown on Escape or a click outside the nav.
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    const onClick = (event: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onClick);
    };
  }, [open]);

  return (
    <header className={`page-header${overHero && !pastHero ? " page-header-over-hero" : ""}${overHeroScrolled ? " page-header-hidden" : ""}`}>
      <div className="page-header-inner">
        {/* The logo opens the map at /, which is the explorer. It must be a
            plain anchor: the explorer attaches on a full page navigation. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a className="brand" href="/" aria-label={`${brand.name} map`}>
          <BrandMark />
          <span>
            <strong>{brand.name}</strong>
            <small>{brand.tagline}</small>
          </span>
        </a>
        <nav className="page-nav" aria-label="Primary navigation" ref={navRef}>
          {home ? (
            <Link
              className="nav-button nav-button-solid nav-account"
              href={home}
              aria-label={`Open workspace for ${session?.name ?? "your account"}`}
            >
              <UserCircle aria-hidden="true" />
              <span>{session?.name ?? "My workspace"}</span>
            </Link>
          ) : (
            <>
              <Link className="nav-button nav-button-ghost" href="/login">Login</Link>
              <Link className="nav-button nav-button-solid" href="/become-a-provider">Become a Provider</Link>
            </>
          )}
          <button
            type="button"
            className="nav-burger"
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            aria-controls={menuId}
            onClick={() => setOpen((value) => !value)}
          >
            {open ? <X aria-hidden="true" /> : <List aria-hidden="true" />}
          </button>
          <div className="nav-dropdown" id={menuId} hidden={!open}>
            <Link className="nav-dropdown-link" href="/homepage" aria-current={current === "home" ? "page" : undefined} onClick={() => setOpen(false)}>Home</Link>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a className="nav-dropdown-link" href="/" onClick={() => setOpen(false)}>Map</a>
            <Link className="nav-dropdown-link" href="/providers" aria-current={current === "providers" ? "page" : undefined} onClick={() => setOpen(false)}>Providers</Link>
            {!home ? (
              <Link className="nav-dropdown-link" href="/become-a-provider" onClick={() => setOpen(false)}>Become a Provider</Link>
            ) : null}
            {home ? (
              <>
                <Link className="nav-dropdown-link nav-dropdown-account" href={home} onClick={() => setOpen(false)}>
                  <UserCircle aria-hidden="true" />
                  <span>{session?.name ?? "My workspace"}</span>
                </Link>
                <button type="button" className="nav-dropdown-link nav-dropdown-signout" onClick={signOut}>Log out</button>
              </>
            ) : (
              <Link className="nav-dropdown-link nav-dropdown-login" href="/login" onClick={() => setOpen(false)}>Login</Link>
            )}
          </div>
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer id="site-footer" className="site-footer">
      <div className="site-footer-inner">
        <div className="site-footer-main">
          <section className="site-footer-about" aria-labelledby="footer-brand-name">
            <div className="site-footer-brand">
              <BrandMark />
              <div>
                <strong id="footer-brand-name">{brand.name}</strong>
                <small>{brand.tagline}</small>
              </div>
            </div>
            <p>Find land by location. Compare lots on the map. List your land for buyers to see.</p>
          </section>

          <nav className="site-footer-group" aria-labelledby="footer-explore-title">
            <h2 id="footer-explore-title">Explore</h2>
            <Link href="/homepage">Home</Link>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/">Map</a>
            <Link href="/providers">Providers</Link>
            <Link href="/become-a-provider">Become a Provider</Link>
          </nav>

          <nav className="site-footer-group" aria-labelledby="footer-manage-title">
            <h2 id="footer-manage-title">For sellers</h2>
            <Link href="/dashboard">My listings</Link>
            <a href="/list-property">Provider listing form</a>
            <Link href="/staff">Staff</Link>
            <a href="/list-property">Add land</a>
          </nav>

        </div>

        <div className="site-footer-bottom">
          <p>© {new Date().getFullYear()} {brand.name}</p>
          <nav className="site-footer-legal" aria-label="Legal information">
            <Link href="/privacy">Privacy Policy</Link>
            <Link href="/terms">Terms and Conditions</Link>
          </nav>
        </div>
      </div>
    </footer>
  );
}
