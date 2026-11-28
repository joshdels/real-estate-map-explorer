"use client";

import { useEffect, useState } from "react";
import { ArrowUp } from "@phosphor-icons/react";

/** Floating button that appears after scrolling and returns to the top. */
export function ScrollTop() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    // Only surface near the bottom of the page, when a lower section is in view.
    const onScroll = () => {
      const bottomGap =
        document.documentElement.scrollHeight - (window.scrollY + window.innerHeight);
      setVisible(bottomGap < window.innerHeight * 0.75);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  const toTop = () => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
  };

  return (
    <button
      type="button"
      className={`scroll-top${visible ? " scroll-top-visible" : ""}`}
      aria-label="Back to top"
      aria-hidden={!visible}
      tabIndex={visible ? 0 : -1}
      onClick={toTop}
    >
      <ArrowUp aria-hidden="true" weight="bold" />
    </button>
  );
}
