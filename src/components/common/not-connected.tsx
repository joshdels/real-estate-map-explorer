"use client";

import { ArrowClockwise, CloudSlash } from "@phosphor-icons/react";

/**
 * Neutral "not connected" panel shown when the backend listing service cannot
 * be reached. No sample data is shown in its place. `onRetry` re-attempts the
 * connection (see `useDataset().retry`).
 */
export function NotConnected({
  onRetry,
  detail,
}: {
  onRetry?: () => void;
  detail?: string;
}) {
  return (
    <section className="page-section not-connected" role="status" aria-live="polite">
      <span className="not-connected-icon" aria-hidden="true">
        <CloudSlash />
      </span>
      <h1>Not connected to the listing service</h1>
      <p className="section-lead">
        We could not reach the service that holds the listings. Please check your
        connection and try again.
      </p>
      {detail ? <p className="not-connected-detail">{detail}</p> : null}
      {onRetry ? (
        <button type="button" className="primary-action" onClick={onRetry}>
          <ArrowClockwise aria-hidden="true" /> Try again
        </button>
      ) : null}
    </section>
  );
}
