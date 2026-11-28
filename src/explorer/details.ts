import { mediaActions, type MediaAction } from '@/explorer/config';
import { phosphorIcon, qs } from '@/explorer/dom';
import type { MediaRequest, Property } from '@/lib/types';
import { brand } from '@/lib/brand';
import { can, getSession } from '@/lib/session';
import type { ListingStatus } from '@/lib/types';
import { uploadPropertyImages } from '@/lib/media-upload';

type PropertyPatch = Partial<Omit<Property, 'id'>>;

export class DetailsPanel {
  readonly panel = qs<HTMLElement>('#details-panel');
  private readonly scroller = qs<HTMLElement>('.details-scroll', this.panel);
  private readonly closeButton = qs<HTMLButtonElement>('#close-details');
  private readonly toggleButton = qs<HTMLButtonElement>('#toggle-details');
  onClose = (): void => {};

  constructor() {
    this.closeButton.addEventListener('click', () => this.close()); this.toggleButton.addEventListener('click', () => this.setCollapsed(!this.panel.classList.contains('is-collapsed')));
    const mobileWidth = matchMedia('(max-width: 900px)'); const shortLandscape = matchMedia('(max-height: 600px) and (orientation: landscape)');
    const sync = () => { if (!mobileWidth.matches || shortLandscape.matches) this.setCollapsed(false); };
    mobileWidth.addEventListener('change', sync); shortLandscape.addEventListener('change', sync);
  }

  private readonly shareButton = qs<HTMLButtonElement>('#detail-share');
  private readonly reportButton = qs<HTMLButtonElement>('#detail-report');
  private readonly minimapButton = qs<HTMLButtonElement>('#property-minimap');
  private readonly actionNote = qs<HTMLElement>('#detail-action-note');
  private readonly quickEditButton = qs<HTMLButtonElement>('#detail-quick-edit');
  private readonly quickEditForm = qs<HTMLFormElement>('#property-quick-edit');
  private readonly cancelQuickEdit = qs<HTMLButtonElement>('#cancel-quick-edit');
  private readonly editPlotButton = qs<HTMLButtonElement>('#edit-plot-points');
  private readonly editPlotNote = qs<HTMLElement>('#edit-plot-note');
  private stopBoundaryEdit = (): void => {};
  private editedPolygon?: Property['polygon'];

  private note(message: string): void {
    this.actionNote.textContent = message;
    this.actionNote.hidden = false;
  }

  private readonly reportPanel = qs<HTMLElement>('#detail-report-panel');

  open(property: Property, onRoute: () => boolean, onLayout: () => boolean, onMedia: (request: MediaRequest) => void, onViewMap: () => void, onReport: (property: Property, reason: string) => void, onUpdate: (property: Property, patch: PropertyPatch) => Promise<Property | undefined>, onStartBoundaryEdit: (points: Property['polygon'], onChange: (points: Property['polygon']) => void) => void, onStopBoundaryEdit: () => void): void {
    const values: Record<string, string> = { '#property-title': property.title, '#property-address': property.address, '#property-area': property.area,
      '#property-price': new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP', maximumFractionDigits: 0 }).format(property.price),
      '#property-measurements': property.measurements || 'Not specified', '#property-status': property.status,
      '#property-description': property.description || 'No description supplied.' };
    Object.entries(values).forEach(([selector, value]) => { qs<HTMLElement>(selector).textContent = value; });
    qs<HTMLElement>('#collapsed-property-title').textContent = property.title;
    qs<HTMLElement>('#property-utilities').replaceChildren(...Object.entries(property.utilities || {}).map(([name, value]) => row(name, value)));
    const routes = property.routeLabels?.length ? property.routeLabels : ['No routes configured'];
    qs<HTMLElement>('#property-routes').replaceChildren(...routes.map((route) => { const item = document.createElement('li'); item.textContent = route; return item; }));
    this.renderImages(property, onMedia);
    this.renderPanorama(property, onMedia);
    qs<HTMLImageElement>('#property-minimap-image').src = staticTileUrl(property.coordinates, 16);
    qs<HTMLElement>('#property-media').replaceChildren(...mediaActions.map((item) => mediaButton(item, property, onRoute, onLayout, onMedia)));
    this.actionNote.hidden = true; this.actionNote.textContent = '';
    this.reportPanel.hidden = true;
    this.setEditing(false);
    this.quickEditButton.hidden = !can(getSession(), 'edit-listing');
    this.fillQuickEdit(property);
    this.editedPolygon = undefined;
    this.stopBoundaryEdit = onStopBoundaryEdit;
    this.quickEditButton.onclick = () => this.setEditing(true);
    this.cancelQuickEdit.onclick = () => { onStopBoundaryEdit(); this.setEditing(false); };
    this.editPlotButton.onclick = () => {
      onStartBoundaryEdit(property.polygon, (points) => {
        this.editedPolygon = points;
        this.editPlotNote.textContent = `${points.length} plot points. Drag a numbered corner or click the map to add one.`;
      });
      this.editPlotButton.classList.add('is-active');
      this.editPlotButton.textContent = 'Editing plot points';
      this.editPlotNote.textContent = `${property.polygon.length} plot points. Drag a numbered corner or click the map to add one.`;
    };
    this.quickEditForm.onsubmit = async (event) => {
      event.preventDefault();
      const form = new FormData(this.quickEditForm);
      const price = Number(form.get('price'));
      if (!Number.isFinite(price) || price < 0) {
        this.note('Enter a valid price of zero or more.');
        return;
      }
      const submit = this.quickEditForm.querySelector<HTMLButtonElement>('button[type="submit"]');
      if (submit) submit.disabled = true;
      try {
        const imageInput = this.quickEditForm.elements.namedItem('images');
        const files = imageInput instanceof HTMLInputElement ? Array.from(imageInput.files ?? []) : [];
        if (files.length) this.note(`Uploading ${files.length} ${files.length === 1 ? 'image' : 'images'}...`);
        const uploadedImages = files.length ? await uploadPropertyImages(files) : [];
        const polygon = this.editedPolygon;
        const updated = await onUpdate(property, {
          title: text(form, 'title'),
          address: text(form, 'address'),
          area: text(form, 'area'),
          price,
          measurements: text(form, 'measurements') || undefined,
          status: text(form, 'status') as ListingStatus,
          description: text(form, 'description') || undefined,
          media: {
            ...property.media,
            images: [...(property.media?.images ?? []), ...uploadedImages],
            aerialVideoUrl: text(form, 'aerialVideoUrl') || undefined,
            walkthroughVideoUrl: text(form, 'walkthroughVideoUrl') || undefined,
          },
          ...(polygon ? { polygon, coordinates: polygonCenter(polygon) } : {}),
        });
        if (!updated) {
          this.note('This listing no longer exists. Refresh the map and try again.');
          return;
        }
        onStopBoundaryEdit();
        this.open(updated, onRoute, onLayout, onMedia, onViewMap, onReport, onUpdate, onStartBoundaryEdit, onStopBoundaryEdit);
        this.note('Listing changes saved.');
      } catch (error) {
        this.note(error instanceof Error ? error.message : 'The listing could not be saved.');
      } finally {
        if (submit) submit.disabled = false;
      }
    };
    this.reportButton.setAttribute('aria-expanded', 'false');
    this.minimapButton.onclick = () => onViewMap();
    this.shareButton.onclick = () => this.shareProperty(property);
    this.reportButton.onclick = () => {
      const open = this.reportPanel.hidden;
      this.reportPanel.hidden = !open;
      this.reportButton.setAttribute('aria-expanded', String(open));
    };
    this.reportPanel.querySelectorAll<HTMLButtonElement>('[data-report-reason]').forEach((button) => {
      button.onclick = () => {
        onReport(property, button.dataset.reportReason || 'Other');
        this.reportPanel.hidden = true;
        this.reportButton.setAttribute('aria-expanded', 'false');
        this.note('Thank you. This listing was flagged and will be reviewed by an admin.');
      };
    });
    this.scroller.scrollTop = 0; this.panel.classList.add('is-open'); this.panel.setAttribute('aria-hidden', 'false'); this.closeButton.focus({ preventScroll: true });
  }

  private fillQuickEdit(property: Property): void {
    const fields: Record<string, string> = {
      title: property.title,
      address: property.address,
      area: property.area,
      price: String(property.price),
      measurements: property.measurements ?? '',
      status: property.status,
      description: property.description ?? '',
      aerialVideoUrl: property.media?.aerialVideoUrl ?? '',
      walkthroughVideoUrl: property.media?.walkthroughVideoUrl ?? '',
    };
    Object.entries(fields).forEach(([name, value]) => {
      const field = this.quickEditForm.elements.namedItem(name);
      if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement || field instanceof HTMLSelectElement) field.value = value;
    });
    const imageInput = this.quickEditForm.elements.namedItem('images');
    if (imageInput instanceof HTMLInputElement) imageInput.value = '';
    const imageCount = property.media?.images?.length ?? 0;
    qs<HTMLElement>('#quick-edit-image-count').textContent = imageCount ? `${imageCount} saved ${imageCount === 1 ? 'image' : 'images'}. New uploads will be added.` : 'No saved images.';
  }

  private setEditing(editing: boolean): void {
    this.scroller.classList.toggle('is-quick-editing', editing);
    this.quickEditForm.hidden = !editing;
    this.quickEditButton.hidden = editing || !can(getSession(), 'edit-listing');
    if (!editing) {
      this.editPlotButton.classList.remove('is-active');
      this.editPlotButton.replaceChildren(phosphorIcon('polygon'), document.createTextNode('Edit plot points'));
      this.editPlotNote.textContent = 'Move existing corners or add a new corner on the map.';
      this.editedPolygon = undefined;
    }
    const title = this.quickEditForm.elements.namedItem('title');
    if (editing && title instanceof HTMLInputElement) title.focus();
  }

  private renderImages(property: Property, onMedia: (request: MediaRequest) => void): void {
    const images = property.media?.images?.filter(Boolean) ?? [];
    const grid = qs<HTMLElement>('#property-images');
    const empty = qs<HTMLElement>('#property-images-empty');
    grid.replaceChildren(...images.map((url, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'property-image-thumb';
      button.setAttribute('aria-label', `Open image ${index + 1} of ${images.length}`);
      const image = document.createElement('img');
      image.src = url;
      image.alt = '';
      image.loading = 'lazy';
      button.append(image);
      button.onclick = () => onMedia({
          title: `${property.title} — Photos`,
          type: 'gallery',
          urls: images,
          isExample: property.id.startsWith('property-'),
        });
      return button;
    }));
    empty.hidden = images.length > 0;
  }

  private renderPanorama(property: Property, onMedia: (request: MediaRequest) => void): void {
    const list = qs<HTMLElement>('#property-panorama-list');
    const empty = qs<HTMLElement>('#property-panorama-empty');
    const url = property.media?.panoramaUrl;
    list.replaceChildren();
    empty.hidden = Boolean(url);
    if (!url) return;
    const button = document.createElement('button');
    button.type = 'button';
    button.append(phosphorIcon('globe'), document.createTextNode('Open 360° view'));
    button.onclick = () => onMedia({ title: `${property.title} — 360° View`, type: 'panorama', url, isExample: property.id.startsWith('property-') });
    list.append(button);
  }

  private shareProperty(property: Property): void {
    const url = `${location.origin}/property/${encodeURIComponent(property.id)}`;
    const title = `${property.title} — ${brand.name}`;
    if (navigator.share) {
      void navigator
        .share({ title, text: `Lot for sale at ${property.address}`, url })
        .then(() => this.note('Share sheet opened.'))
        .catch(() => this.openFacebookShare(url));
      return;
    }
    this.openFacebookShare(url);
  }

  private openFacebookShare(url: string): void {
    const share = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`;
    const opened = window.open(share, '_blank', 'noopener,noreferrer,width=640,height=640');
    if (opened) {
      this.note('Opened Facebook share in a new tab.');
      return;
    }
    void navigator.clipboard
      ?.writeText(url)
      .then(() => this.note('Pop-up blocked. The lot listing link was copied instead.'))
      .catch(() => this.note(`Copy this link to share: ${url}`));
  }

  setCollapsed(collapsed: boolean): void { this.panel.classList.toggle('is-collapsed', collapsed); this.toggleButton.setAttribute('aria-expanded', String(!collapsed)); this.toggleButton.setAttribute('aria-label', collapsed ? 'Expand lot details' : 'Collapse lot details'); this.scroller.inert = collapsed; }
  close(): void { if (!this.panel.classList.contains('is-open')) return; this.stopBoundaryEdit(); this.panel.classList.remove('is-open'); this.panel.setAttribute('aria-hidden', 'true'); this.setCollapsed(false); this.onClose(); }
}

function text(form: FormData, key: string): string { return String(form.get(key) ?? '').trim(); }
function polygonCenter(points: Property['polygon']): Property['coordinates'] { return [points.reduce((sum, point) => sum + point[0], 0) / points.length, points.reduce((sum, point) => sum + point[1], 0) / points.length]; }

function staticTileUrl([lat, lng]: [number, number], zoom: number): string {
  const n = 2 ** zoom;
  const x = Math.floor(((lng + 180) / 360) * n);
  const latRad = (lat * Math.PI) / 180;
  const y = Math.floor(((1 - Math.asinh(Math.tan(latRad)) / Math.PI) / 2) * n);
  return `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${zoom}/${y}/${x}`;
}

function row(name: string, value: string): HTMLElement { const wrap = document.createElement('div'); const dt = document.createElement('dt'); const dd = document.createElement('dd'); dt.textContent = name; dd.textContent = value; wrap.append(dt, dd); return wrap; }
function mediaButton(item: MediaAction, property: Property, onRoute: () => boolean, onLayout: () => boolean, onMedia: (request: MediaRequest) => void): HTMLButtonElement {
  const button = document.createElement('button'); button.type = 'button'; button.className = `feature-button feature-${item.key ?? item.type}`;
  const label = document.createElement('span'); label.textContent = item.label; button.append(phosphorIcon(item.icon), label);
  if (item.type === 'route' || item.type === 'layout') { button.setAttribute('aria-pressed', 'false'); button.addEventListener('click', () => { const active = item.type === 'route' ? onRoute() : onLayout(); button.classList.toggle('is-active', active); button.setAttribute('aria-pressed', String(active)); }); return button; }
  const value = item.key ? property.media?.[item.key] : undefined; const available = Array.isArray(value) ? value.length > 0 : Boolean(value);
  if (available) button.addEventListener('click', () => onMedia({ title: `${property.title} — ${item.label}`, type: item.mediaType!, url: typeof value === 'string' ? value : undefined, urls: Array.isArray(value) ? value : undefined, isExample: property.id.startsWith('property-') }));
  else { button.setAttribute('aria-disabled', 'true'); button.title = `${item.label} asset has not been supplied`; }
  return button;
}
