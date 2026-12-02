"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { PropertyMedia } from "@/lib/types";
import type { Coordinate } from "@/lib/types";
import { googleMapsDirectionsUrl } from "@/lib/directions";
import {
  CubeFocus,
  Drone,
  Images,
  Path,
  NavigationArrow,
  PersonSimpleWalk,
  Polygon,
  type Icon,
} from "@phosphor-icons/react";

declare global {
  interface Window {
    pannellum?: {
      viewer(
        element: HTMLElement,
        options: Record<string, unknown>,
      ): { destroy(): void };
    };
  }
}

type Popup =
  | { kind: "gallery"; label: string }
  | { kind: "panorama"; label: string; url: string }
  | { kind: "video"; label: string; url: string };

function youTubeId(value: string): string | null {
  try {
    const url = new URL(value);
    if (url.hostname === "youtu.be") return url.pathname.slice(1).split("/")[0] || null;
    if (url.hostname.endsWith("youtube.com")) {
      if (url.pathname === "/watch") return url.searchParams.get("v");
      if (url.pathname.startsWith("/embed/") || url.pathname.startsWith("/shorts/"))
        return url.pathname.split("/")[2] || null;
    }
  } catch {
    return null;
  }
  return null;
}

export function PropertyMedia({
  title,
  media,
  mapHref,
  coordinates,
}: {
  title: string;
  media: PropertyMedia;
  mapHref: string;
  coordinates: Coordinate;
}) {
  const images = (media.images ?? []).filter(Boolean);
  const firstView = media.panoramaPoints?.[0];
  const [popup, setPopup] = useState<Popup | null>(null);
  const [index, setIndex] = useState(0);
  const panoRef = useRef<HTMLDivElement>(null);

  const close = useCallback(() => setPopup(null), []);

  useEffect(() => {
    if (!popup) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
      if (popup.kind === "gallery" && images.length > 1) {
        if (event.key === "ArrowRight") setIndex((i) => (i + 1) % images.length);
        if (event.key === "ArrowLeft") setIndex((i) => (i - 1 + images.length) % images.length);
      }
    };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [popup, images.length, close]);

  useEffect(() => {
    if (popup?.kind !== "panorama" || !panoRef.current) return;
    const node = panoRef.current;
    if (!window.pannellum) {
      node.textContent = "The 360° viewer could not load.";
      return;
    }
    const viewer = window.pannellum.viewer(node, {
      type: "equirectangular",
      panorama: popup.url,
      autoLoad: true,
      showControls: true,
      compass: false,
      escapeHTML: true,
    });
    return () => viewer.destroy();
  }, [popup]);

  const features: {
    label: string;
    icon: Icon;
    cls: string;
    onClick?: () => void;
    href?: string;
    disabled?: boolean;
    external?: boolean;
  }[] = [
    {
      label: "360 views",
      icon: CubeFocus,
      cls: "feature-panoramaUrl",
      onClick: firstView?.url || media.panoramaUrl
        ? () => setPopup({ kind: "panorama", label: firstView?.title || "360 view", url: firstView?.url || media.panoramaUrl! })
        : undefined,
      disabled: !firstView?.url && !media.panoramaUrl,
    },
    { label: "Lot Layout", icon: Polygon, cls: "feature-layout", href: mapHref },
    {
      label: "Drone Aerial",
      icon: Drone,
      cls: "feature-aerialVideoUrl",
      onClick: media.aerialVideoUrl
        ? () => setPopup({ kind: "video", label: "Drone Aerial", url: media.aerialVideoUrl! })
        : undefined,
      disabled: !media.aerialVideoUrl,
    },
    {
      label: "Walkthrough",
      icon: PersonSimpleWalk,
      cls: "feature-walkthroughVideoUrl",
      onClick: media.walkthroughVideoUrl
        ? () => setPopup({ kind: "video", label: "Walkthrough", url: media.walkthroughVideoUrl! })
        : undefined,
      disabled: !media.walkthroughVideoUrl,
    },
    {
      label: "Photos",
      icon: Images,
      cls: "feature-images",
      onClick: images.length
        ? () => {
            setIndex(0);
            setPopup({ kind: "gallery", label: "Photos" });
          }
        : undefined,
      disabled: images.length === 0,
    },
    { label: "Routes", icon: Path, cls: "feature-route", href: mapHref },
    {
      label: "Get directions",
      icon: NavigationArrow,
      cls: "feature-directions",
      href: googleMapsDirectionsUrl(coordinates),
      external: true,
    },
  ];

  const videoId = popup?.kind === "video" ? youTubeId(popup.url) : null;

  // Hide a media action when it has no data for this listing, rather than
  // showing a dead, disabled control. Link actions (Lot Layout, Routes) always
  // have a destination, so they stay visible.
  const availableFeatures = features.filter((item) => !item.disabled);

  return (
    <>
      <div className="feature-grid">
        {availableFeatures.map((item) => {
          const ItemIcon = item.icon;
          return item.href ? (
            <a
              key={item.label}
              className={`feature-button ${item.cls}`}
              href={item.href}
              target={item.external ? "_blank" : undefined}
              rel={item.external ? "noopener noreferrer" : undefined}
              aria-label={item.external ? `Get directions to ${title} in Google Maps` : undefined}
            >
              <ItemIcon aria-hidden="true" /> {item.label}
            </a>
          ) : (
            <button
              key={item.label}
              type="button"
              className={`feature-button ${item.cls}`}
              onClick={item.onClick}
            >
              <ItemIcon aria-hidden="true" /> {item.label}
            </button>
          );
        })}
      </div>

      {popup ? (
        <div
          className="media-backdrop"
          onClick={(event) => {
            if (event.target === event.currentTarget) close();
          }}
        >
          <section className="media-dialog" role="dialog" aria-modal="true" aria-label={`${title} — ${popup.label}`}>
            <header>
              <div>
                <span className="panel-kicker">Lot media</span>
                <h2>{popup.label}</h2>
              </div>
              <button type="button" onClick={close} aria-label="Close media viewer">
                ×
              </button>
            </header>
            <div className="media-stage">
              {popup.kind === "panorama" ? (
                <div ref={panoRef} className="panorama-viewer" />
              ) : null}
              {popup.kind === "video" ? (
                videoId ? (
                  <iframe
                    src={`https://www.youtube-nocookie.com/embed/${videoId}?rel=0`}
                    title={`${title} — ${popup.label}`}
                    allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                    allowFullScreen
                    referrerPolicy="strict-origin-when-cross-origin"
                  />
                ) : (
                  <video src={popup.url} controls playsInline />
                )
              ) : null}
              {popup.kind === "gallery" ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={images[index].url}
                    alt={images[index].title || `${title}, photo ${index + 1} of ${images.length}`}
                  />
                  {images.length > 1 ? (
                    <>
                      <button
                        type="button"
                        className="gallery-nav gallery-previous"
                        aria-label="Previous image"
                        onClick={() => setIndex((i) => (i - 1 + images.length) % images.length)}
                      >
                        ‹
                      </button>
                      <button
                        type="button"
                        className="gallery-nav gallery-next"
                        aria-label="Next image"
                        onClick={() => setIndex((i) => (i + 1) % images.length)}
                      >
                        ›
                      </button>
                      <span className="gallery-count">
                        {index + 1} / {images.length}
                      </span>
                    </>
                  ) : null}
                </>
              ) : null}
            </div>
            <p className="media-caption">
              Sample media placeholder. Verify and replace before production use.
            </p>
          </section>
        </div>
      ) : null}
    </>
  );
}
