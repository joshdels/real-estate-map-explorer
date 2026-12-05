"use client";

import { useEffect } from "react";
import { brand } from "@/lib/brand";
import { isProductionMode } from "@/lib/runtime-mode";

export function MapExplorer({ workspaceMode = false, mapOnly = false }: { workspaceMode?: boolean; mapOnly?: boolean }) {
  useEffect(() => {
    void import("@/explorer/main").then(({ initializeApp }) => initializeApp());
  }, []);

  return (
    <>
  <main className={`app-shell${workspaceMode ? " listing-workspace-shell" : ""}${mapOnly ? " map-only-shell" : ""}`} aria-label={workspaceMode ? `${brand.name} lot listing workspace` : `${brand.name} map`}>
    <div id="explorer-loading" className="explorer-loading" role="status" aria-live="polite" aria-label="Loading the map and lot listings" />
    <header className="site-header">
      {/* Plain anchors on purpose: src/main.ts attaches once per page load, so
          leaving and re-entering the explorer must be a full navigation. */}
      {/* eslint-disable @next/next/no-html-link-for-pages */}
      <a className="brand" href="/" aria-label={`${brand.name} map`}>
        <span className="brand-mark" aria-hidden="true">
          <svg viewBox="0 0 64 64" width="26" height="26" fill="none" role="presentation">
            <line x1="13" y1="20" x2="51" y2="20" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
            <ellipse cx="13" cy="20" rx="7" ry="2.7" stroke="currentColor" strokeWidth="2.4" />
            <ellipse cx="51" cy="20" rx="7" ry="2.7" stroke="currentColor" strokeWidth="2.4" />
            <rect x="26" y="16.5" width="12" height="9.5" rx="3.2" stroke="currentColor" strokeWidth="2.6" />
            <circle cx="32" cy="27.5" r="1.9" fill="currentColor" />
            <path d="M16 52 L25 39 L50 43 L43 55 Z" stroke="currentColor" strokeWidth="2.8" strokeLinejoin="round" />
            <circle cx="25" cy="39" r="2.2" fill="currentColor" />
          </svg>
        </span>
        <span><strong>{brand.name}</strong><small>{brand.tagline}</small></span>
      </a>
      <nav className="site-nav" aria-label="Primary navigation">
        <div className="view-switch" role="group" aria-label="Choose how to browse lots">
          <button id="view-map-button" type="button" className="is-active" aria-pressed="true">
            <i className="ph ph-map-pin" aria-hidden="true" /> Map
          </button>
          <button id="view-list-button" type="button" aria-pressed="false">
            <i className="ph ph-list" aria-hidden="true" /> List
          </button>
        </div>
        <a id="map-auth-link" className="site-nav-link map-nav-login" href="/login">Login</a>
        <a id="map-provider-cta" className="nav-cta" href="/become-a-provider">Become a Provider</a>
        {/* CSS-only menu (native <details>): no React state, keeps this markup
            declarative. Links are plain anchors so the explorer re-attaches. */}
        <details className="map-menu">
          <summary className="nav-burger" aria-label="Open menu">
            <i className="ph ph-list" aria-hidden="true" />
          </summary>
          <div className="map-menu-panel" role="menu">
            <a href="/homepage" role="menuitem">Home</a>
            <a href="/" role="menuitem">Map</a>
            <a href="/providers" role="menuitem">Providers</a>
            <a id="map-menu-provider" href="/become-a-provider" role="menuitem">Become a Provider</a>
            <a id="map-menu-auth" href="/login" role="menuitem">Login</a>
          </div>
        </details>
        {/* eslint-enable @next/next/no-html-link-for-pages */}
      </nav>
    </header>
    <button id="map-new-property" className="map-new-property" type="button" hidden>
      <i className="ph ph-plus" aria-hidden="true" /> New property
    </button>
    <div className="map-area-filter" aria-label="Filter map by location">
      <label><span className="sr-only">Province</span><select id="map-filter-province" defaultValue=""><option value="">All provinces</option></select></label>
      <label><span className="sr-only">City or municipality</span><select id="map-filter-city" defaultValue="" disabled><option value="">All cities</option></select></label>
    </div>
    <aside id="property-search" className="listing-panel" aria-label="Lot plan listings">
      <section className="listing-search" aria-labelledby="listing-heading">
        <div className="listing-heading-row">
          <div><p className="eyebrow">Explore lot plans</p><h1 id="listing-heading">Land for development across the Philippines</h1></div>
          <span id="listing-count" className="listing-count" aria-live="polite">Loading…</span>
        </div>
        <label className="search-field search-keywords">
          <span className="sr-only">What kind of land are you looking for?</span>
          <i className="ph ph-magnifying-glass" aria-hidden="true" />
          <input id="property-search-input" type="search" placeholder="Lot, seller, or keyword" autoComplete="off" />
        </label>
        <fieldset className="area-filter">
          <legend>Search by official area</legend>
          <label><span>Region</span><select id="filter-region" defaultValue=""><option value="">All regions</option></select></label>
          <label><span>Province</span><select id="filter-province" defaultValue=""><option value="">All provinces</option></select></label>
          <label><span>City / municipality</span><select id="filter-city" defaultValue="" disabled><option value="">All cities</option></select></label>
          <p id="area-status" className="area-status" role="status" aria-live="polite"></p>
        </fieldset>
        <div className="portal-search-grid">
          <label><span>Offer</span><select id="filter-purpose" defaultValue=""><option value="">All lots for sale</option><option value="sale">For sale</option></select></label>
          <label><span>Land</span><select id="filter-type" defaultValue=""><option value="">All development land</option><option value="lot">Lot plan or open land</option></select></label>
          <label><span>Sort by</span><select id="filter-sort" defaultValue="recommended"><option value="recommended">Recommended</option><option value="newest">Newest</option><option value="price-asc">Price: low to high</option><option value="price-desc">Price: high to low</option></select></label>
          <label><span>Street or landmark</span><input id="property-location-input" type="search" placeholder="Street or landmark" autoComplete="off" /></label>
          <label><span>Minimum price</span><select id="property-min-price" defaultValue=""><option value="">No minimum</option><option value="20000">₱20K</option><option value="1000000">₱1M</option><option value="3000000">₱3M</option><option value="5000000">₱5M</option></select></label>
          <label><span>Maximum price</span><select id="property-max-price" defaultValue=""><option value="">No maximum</option><option value="50000">₱50K</option><option value="2000000">₱2M</option><option value="5000000">₱5M</option><option value="10000000">₱10M</option></select></label>
        </div>
        <div className="listing-filters" role="group" aria-label="Filter by listing status">
          <button type="button" className="is-active" data-listing-filter="All" aria-pressed="true">All</button>
          <button type="button" data-listing-filter="Available" aria-pressed="false">Available</button>
          <button type="button" data-listing-filter="Reserved" aria-pressed="false">Reserved</button>
          <button id="clear-filters" type="button" className="clear-filters">Clear filters</button>
        </div>
        <p className="recommended-note">“Recommended” ranks listings by the review rating of the provider, then by staff review and recency.</p>
        <p id="listing-action-note" className="sr-only" role="status" aria-live="polite"></p>
        <div id="property-list" className="property-list" aria-live="polite" aria-busy="true">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="property-card-skeleton" aria-hidden="true">
              <div className="property-card-skeleton-media" />
              <div className="property-card-skeleton-lines">
                <span className="skeleton-line skeleton-line-lg" />
                <span className="skeleton-line skeleton-line-md" />
                <span className="skeleton-line skeleton-line-sm" />
              </div>
            </div>
          ))}
        </div>
        <p id="property-list-empty" className="property-list-empty" hidden>No lots match this search. Try another place or filter.</p>
        <p className="sample-disclosure">{brand.sampleNotice ? `${brand.sampleNotice} ` : ""}{brand.boundaryCredit} Satellite imagery © Esri.</p>
      </section>
    </aside>
    <div id="map" className="map" aria-label="Interactive satellite map of available lots"></div>
    <div className="mobile-view-switcher" aria-label="Choose lot view">
      <button id="show-map-button" type="button" aria-pressed="true"><i className="ph ph-map-pin" aria-hidden="true" /> Map</button>
      <button id="show-list-button" type="button" aria-pressed="false"><i className="ph ph-list" aria-hidden="true" /> List</button>
    </div>
    <section id="agent-card" className="agent-card" aria-label="Land specialist" hidden>
      <button id="agent-close" className="agent-close" type="button" aria-label="Hide specialist contact"><i className="ph ph-x" aria-hidden="true" /></button>
      <div className="agent-heading"><span id="agent-initials" className="avatar" aria-hidden="true"></span><span><strong id="agent-name"></strong><small id="agent-role"></small></span></div>
      <a id="agent-call" className="contact-button contact-call" href="#">
        <i className="ph ph-phone contact-emoji" aria-hidden="true" />
        <span id="agent-phone"></span>
      </a>
      <a id="agent-message" className="contact-button contact-message" href="#" target="_blank" rel="noopener noreferrer">
        <i className="ph ph-globe contact-emoji" aria-hidden="true" />
        <span>Visit Page</span>
      </a>
    </section>
    <aside id="nearby-map-panel" className="nearby-map-panel" aria-labelledby="nearby-map-title" aria-hidden="true">
      <header>
        <div><h2 id="nearby-map-title">Routes</h2></div>
        <button id="nearby-map-close" type="button" aria-label="Close nearby places"><i className="ph ph-x" aria-hidden="true" /></button>
      </header>
      <p id="nearby-map-status" className="nearby-map-status" role="status" aria-live="polite"></p>
      <div id="nearby-map-filters" className="nearby-map-filters" role="group" aria-label="Filter nearby places by category"></div>
      <div id="nearby-map-list" className="nearby-map-list"></div>
    </aside>
    <aside id="admin-panel" className="admin-panel" aria-labelledby="admin-title" aria-hidden="true">
      <header className="admin-header">
        <div><h1 id="admin-title">Lot plan listing workspace</h1><p>Add land details, photos, and an approximate map boundary</p></div>
        <button id="close-admin" className="admin-close" type="button" aria-label="Close admin console"><i className="ph ph-x" aria-hidden="true" /></button>
      </header>
      <nav className="admin-tabs" aria-label="Admin sections">
        <button type="button" data-admin-tab="properties" className="is-active">Lots</button>
        <button type="button" data-admin-tab="utilities">Utilities</button>
      </nav>
      <div className="admin-scroll">
        <section data-admin-view="properties">
          <form id="property-form" className="admin-form">
            <h2>Add a new lot</h2><p className="form-help">Draw the approximate boundary first. Nearby lot plans appear on the map so you can avoid overlaps.</p>
            <details className="create-section" open><summary><span>1. Draw the lot boundary</span><i className="ph ph-caret-down" aria-hidden="true" /></summary><div className="create-section-body"><div id="boundary-points" className="point-list"></div>
              <div className="boundary-actions"><button id="pin-boundary" className="outline-button" type="button"><i className="ph ph-map-pin-plus" aria-hidden="true" /> Start drawing</button><button id="clear-boundary" className="secondary-button" type="button" hidden><i className="ph ph-trash" aria-hidden="true" /> Clear points</button></div>
              <p className="form-help">Add at least three points, then press “Finish boundary”. Violet outlines are neighboring lots. These are approximate and not surveyed.</p>
              <p id="boundary-overlap-status" className="boundary-overlap-status" role="status" aria-live="polite">No boundary drawn yet.</p></div>
            </details>
            <details className="create-section" open><summary><span>2. Listing basics</span><i className="ph ph-caret-down" aria-hidden="true" /></summary><div className="create-section-body">
              <p className="form-help">Name the lot and choose who manages the listing.</p>
              <label>Listing title<input name="title" required placeholder="e.g., LOT 003" /></label>
              <label>Street name<input name="address" required placeholder="e.g., Maharlika Avenue" /></label>
              <label>Listed by<select id="property-provider" name="providerId"></select></label>
              <label>Listing group (optional)<select id="property-group" name="groupId"></select></label>
              <div className="form-grid"><label>Offer<select name="purpose"><option value="sale">For sale</option></select></label><label>Status<select name="status"><option>Available</option><option>Reserved</option><option>Sold</option></select></label></div>
              <label>Land type<select name="propertyType"><option value="lot">Lot plan or open development land</option></select></label>
            </div></details>
            <details className="create-section" open><summary><span>3. Lot details</span><i className="ph ph-caret-down" aria-hidden="true" /></summary><div className="create-section-body">
              <p className="form-help">Add the information buyers need to compare this land.</p>
              <div className="form-grid"><label>Area<input name="area" required placeholder="500 sqm" /></label><label>Price (PHP)<input name="price" required type="number" min="0" step="1" placeholder="2500000" /></label></div>
              <label>Measurements<input name="measurements" placeholder="25m × 20m" /></label>
              <label>Intended land use<input name="landUse" maxLength={80} placeholder="Residential development" /></label>
              <label>Road access<input name="roadAccess" maxLength={120} placeholder="Paved barangay road along the west boundary" /></label>
              <label>Description<textarea name="description" rows={4} placeholder="Road access, utilities, and development potential"></textarea></label>
            </div></details>
            <details className="create-section" open><summary><span>4. Photos and views <small>(optional)</small></span><i className="ph ph-caret-down" aria-hidden="true" /></summary><div className="create-section-body">
              <p className="form-help">Add buyer-facing photos, 360 views, or video links.</p>
              <label>Photos in display order<textarea name="images" rows={5} placeholder={"Road frontage | https://example.com/road-frontage.jpg\nLot view | https://example.com/lot-view.jpg"}></textarea></label>
              <label>Drone / aerial video link<input name="aerialVideoUrl" type="url" placeholder="YouTube, Vimeo, or embedded video link" /></label>
              <label>Site walkthrough video link<input name="walkthroughVideoUrl" type="url" placeholder="YouTube, Vimeo, or embedded video link" /></label>
              <div className="media-subsection"><strong>360 views</strong><p className="form-help">Place each view on the map, then add its title and embedded link.</p><div id="new-360-list" className="panorama-edit-list"></div>
              <button id="add-new-360-point" className="outline-button" type="button"><i className="ph ph-map-pin-plus" aria-hidden="true" /> Add 360 view on map</button></div>
            </div></details>
            <button className="save-button" type="submit">Save lot</button>
          </form>
          <p id="property-form-status" className="form-help" role="status" aria-live="polite"></p>
        </section>
        <section data-admin-view="utilities" hidden>
          <form id="utilities-form" className="admin-form">
            <h2><i className="ph ph-lightning" aria-hidden="true" /> Utility services</h2><p className="form-help">Add each option as a chip. Saved options are reused as suggestions and applied to new lot listings.</p>
            <div id="utility-fields" className="utility-fields"></div>
            <datalist id="utility-suggestions"></datalist>
            <button className="save-button" type="submit">Save utility options</button>
          </form>
        </section>
      </div>
    </aside>
    <aside id="details-panel" className="details-panel" aria-labelledby="property-title" aria-hidden="true">
      <button id="toggle-details" className="sheet-toggle" type="button" aria-controls="property-details-content" aria-expanded="true" aria-label="Collapse lot details">
        <i className="ph ph-caret-down" aria-hidden="true" />
      </button>
      <p id="collapsed-property-title" className="collapsed-property-title" aria-hidden="true"></p>
      <button id="close-details" className="close-button" type="button" aria-label="Close lot details"><i className="ph ph-x" aria-hidden="true" /></button>
      <div id="property-details-content" className="details-scroll" role="region" aria-label="Lot details" tabIndex={0}>
        <div className="details-title-row">
          <h1 id="property-title">Lot details</h1>
          <button id="detail-quick-edit" className="detail-quick-edit" type="button" hidden>
            <i className="ph ph-pencil-simple" aria-hidden="true" /> Edit
          </button>
        </div>
        <p id="property-address" className="property-address"></p>
        <figure id="property-cover" className="property-cover" hidden>
          <button id="property-cover-button" className="property-cover-button" type="button">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img id="property-cover-image" className="property-cover-image" alt="" loading="lazy" />
          </button>
          <button id="property-cover-more" className="property-cover-more" type="button">
            <i className="ph ph-images" aria-hidden="true" /> <span id="property-cover-more-label">View more photos</span>
          </button>
        </figure>
        <form id="property-quick-edit" className="property-quick-edit" hidden>
          <p className="property-quick-edit-intro">Update the listing information shown to buyers.</p>
          <label>Listing title<input name="title" required maxLength={120} /></label>
          <label>Address<input name="address" required maxLength={180} /></label>
          <div className="quick-edit-grid">
            <label>Area<input name="area" required maxLength={80} /></label>
            <label>Price<input name="price" required type="number" min="0" step="1" inputMode="numeric" /></label>
          </div>
          <label>Status<select name="status" required><option value="Available">Available</option><option value="Reserved">Reserved</option><option value="Sold">Sold</option></select></label>
          <label>Description<textarea name="description" rows={5} maxLength={1200} /></label>
          <div className="quick-edit-media-group" aria-label="Listing photos and views">
            <fieldset className="quick-edit-media-card">
              <legend>Manage photos</legend>
              <div id="quick-edit-photo-list" className="photo-edit-list"></div>
              <label className="photo-upload">Add photos<input name="images" type="file" accept="image/jpeg,image/png,image/webp" multiple /></label>
              <p id="quick-edit-image-count">No saved images.</p>
            </fieldset>
            <fieldset className="quick-edit-media-card">
              <legend>Manage 360 views</legend>
              <div className="panorama-edit-list" id="quick-edit-360-list"></div>
              <button id="add-360-point" className="outline-button" type="button"><i className="ph ph-map-pin-plus" aria-hidden="true" /> Add 360 view on map</button>
              <p id="quick-edit-360-note">Click the button, then click the map to place one or more white circles.</p>
            </fieldset>
            <fieldset className="quick-edit-media-card">
              <legend>Drone video</legend>
              <label>Drone video link<input name="aerialVideoUrl" type="url" inputMode="url" placeholder="https://..." /></label>
            </fieldset>
            <fieldset className="quick-edit-media-card">
              <legend>Walkthrough</legend>
              <label>Walkthrough link<input name="walkthroughVideoUrl" type="url" inputMode="url" placeholder="https://..." /></label>
            </fieldset>
          </div>
          <div className="quick-edit-boundary">
            <button id="edit-plot-points" className="outline-button" type="button"><i className="ph ph-polygon" aria-hidden="true" /> Edit plot points</button>
            <p id="edit-plot-note">Move existing corners or add a new corner on the map.</p>
          </div>
          <div className="quick-edit-actions">
            <button className="save-button" type="submit">Save changes</button>
            <button id="cancel-quick-edit" className="secondary-button" type="button">Cancel</button>
          </div>
          <div className="quick-edit-archive">
            <div><strong>Archive listing</strong><p>Keep this property saved but hide it from the public map.</p></div>
            <button id="archive-listing" className="archive-listing-button" type="button"><i className="ph ph-archive" aria-hidden="true" /> Archive</button>
          </div>
        </form>
        <dl className="property-facts">
          <div><dt>Area</dt><dd id="property-area"></dd></div><div><dt>Price</dt><dd id="property-price"></dd></div>
          <div><dt>Status</dt><dd><span id="property-status" className="status-pill"></span></dd></div>
        </dl>
        <div id="property-media" className="feature-grid" aria-label="Lot tools"></div>
        <div className="detail-actions">
          <button id="detail-share" className="detail-action detail-action-share" type="button">
            <i className="ph ph-share-network" aria-hidden="true" /> Share this lot
          </button>
        </div>
        <p id="detail-action-note" className="detail-action-note" role="status" aria-live="polite" hidden></p>
        <section className="detail-section"><h2>Description</h2><p id="property-description"></p></section>
        <section className="detail-section"><h2><i className="ph ph-lightning" aria-hidden="true" /> Utilities available</h2><dl id="property-utilities" className="detail-list"></dl></section>
        <section className="detail-section panorama-section"><h2><i className="ph ph-globe-hemisphere-west" aria-hidden="true" /> 360 views</h2><p className="panorama-section-intro">Look around from points captured on the lot.</p><div id="property-panorama-list" className="panorama-list"></div><p id="property-panorama-empty" className="detail-empty" hidden>No 360 views yet.</p></section>
        <button id="detail-report" className="detail-action detail-action-report detail-report-action" type="button">
          <i className="ph ph-flag" aria-hidden="true" /> Report this listing
        </button>
        <div id="detail-report-panel" className="detail-report-panel" role="group" aria-label="Report this listing" hidden>
          <p>Why are you reporting this listing? An admin will review it.</p>
          <div className="detail-report-reasons">
            <button type="button" data-report-reason="Sexual or explicit content">Sexual / explicit</button>
            <button type="button" data-report-reason="Scam or fraudulent listing">Scam / fraud</button>
            <button type="button" data-report-reason="Inappropriate or offensive">Inappropriate</button>
            <button type="button" data-report-reason="Other">Other</button>
          </div>
        </div>
        {!isProductionMode ? <p className="data-note">Property information shown here is sample content and must be independently verified.</p> : null}
      </div>
    </aside>
    <div id="admin-dialog" className="dialog-backdrop" hidden>
      <section className="dialog" role="dialog" aria-modal="true" aria-labelledby="admin-access-title">
        <button id="cancel-admin" className="dialog-close" type="button" aria-label="Cancel admin access"><i className="ph ph-x" aria-hidden="true" /></button><i className="ph ph-lock-key dialog-icon" aria-hidden="true" />
        <h2 id="admin-access-title">List your lot plan</h2>
        <p className="signup-intro">Create an account, add your land information and images, and place its approximate lot plan on the map.</p>
        <ol className="signup-steps" aria-label="How lot listing works"><li><b>1</b><span>Sign in securely</span></li><li><b>2</b><span>Add accurate land details</span></li><li><b>3</b><span>Submit your listing</span></li></ol>
        <p id="auth-status" className="auth-status">{isProductionMode ? "Sign in with your email and password." : "Sign in with your email and password, or use a local demo passcode."}</p>
        <a id="django-sign-in" className="primary-button auth-login-link" href="/login">Sign in with email</a>
        <button id="django-sign-out" className="outline-button" type="button" hidden>Sign out</button>
        <div className="auth-divider" hidden={isProductionMode}><span>or local access</span></div>
        <form id="admin-access-form" hidden={isProductionMode}><input name="username" type="text" value="local-admin" autoComplete="username" readOnly hidden /><label className="dialog-label">Passcode (demo: “admin” or “staff”)<input id="admin-passcode" type="password" required autoComplete="current-password" /></label><p id="admin-access-error" className="form-error" role="alert"></p><button className="primary-button" type="submit">Open listing workspace</button></form>
        <p className="form-help">Listing as a client? <a href="/dashboard">Open the client dashboard</a> to manage your listings and groups.</p>
      </section>
    </div>
    <div id="media-dialog" className="media-backdrop" hidden>
      <section className="media-dialog" role="dialog" aria-modal="true" aria-labelledby="media-title">
        <header><div><h2 id="media-title">Media viewer</h2></div><button id="close-media" type="button" aria-label="Close media viewer"><i className="ph ph-x" aria-hidden="true" /></button></header>
        <p id="media-caption" className="media-caption"></p>
        <div id="media-stage" className="media-stage"></div>
      </section>
    </div>
    <noscript><p className="fatal-message">JavaScript is required to use the interactive lot plan map.</p></noscript>
    <div id="app-status" className="fatal-message" role="alert" hidden></div>
  </main>
    </>
  );
}
