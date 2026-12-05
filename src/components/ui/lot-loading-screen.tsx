"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { navigationLoadingTarget } from "@/lib/navigation-loading";

export function LotLoadingScreen({ overlay = false }: { overlay?: boolean }) {
  const container = useRef<HTMLDivElement>(null);
  const eyebrow = useRef<HTMLParagraphElement>(null);
  const heading = useRef<HTMLElement>(null);
  const note = useRef<HTMLElement>(null);
  const pathname = usePathname();

  useEffect(() => {
    if (!overlay) return;

    const showForLotLink = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
        return;

      const target = event.target;
      const anchor = target instanceof Element ? target.closest<HTMLAnchorElement>("a[href]") : null;
      if (!anchor || anchor.target === "_blank" || anchor.origin !== window.location.origin) return;
      const nextTarget = navigationLoadingTarget(anchor.pathname, anchor.textContent ?? "");
      if (!nextTarget) return;

      const openingMap = nextTarget === "map";
      container.current?.setAttribute("aria-label", openingMap ? "Opening parcel map" : "Opening lot details");
      if (eyebrow.current) eyebrow.current.textContent = openingMap ? "Opening parcel map" : "Opening lot details";
      if (heading.current) heading.current.textContent = openingMap ? "Loading parcels and locations" : "Loading plan and location";
      if (note.current) note.current.textContent = openingMap ? "Preparing the map for you." : "Preparing the listing for you.";
      container.current?.removeAttribute("hidden");
    };

    document.addEventListener("click", showForLotLink);
    return () => document.removeEventListener("click", showForLotLink);
  }, [overlay]);

  useEffect(() => {
    if (overlay) container.current?.setAttribute("hidden", "");
  }, [overlay, pathname]);

  return (
    <div
      ref={container}
      className={`lot-loading${overlay ? " lot-loading-overlay" : ""}`}
      role="status"
      aria-live="polite"
      aria-label="Opening lot details"
      hidden={overlay}
    >
      <div className="lot-loading-content">
        <div className="loading-map-mark" aria-hidden="true">
          <span></span><span></span><span></span><span></span>
          <i className="ph ph-map-pin" />
        </div>
        <p ref={eyebrow} className="eyebrow">Opening lot details</p>
        <strong ref={heading}>Loading plan and location</strong>
        <div className="loading-progress" aria-hidden="true"><span></span></div>
        <small ref={note}>Preparing the listing for you.</small>
      </div>
    </div>
  );
}

export function LotNavigationOverlay() {
  return <LotLoadingScreen overlay />;
}
