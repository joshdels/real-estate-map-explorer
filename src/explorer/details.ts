import { mediaActions, type MediaAction } from '@/explorer/config';
import { phosphorIcon, qs } from '@/explorer/dom';
import type { MediaRequest, PanoramaPoint, Property, PropertyImage } from '@/lib/types';
import { brand } from '@/lib/brand';
import { can, getSession } from '@/lib/session';
import type { ListingStatus } from '@/lib/types';
import { uploadPropertyImages } from '@/lib/media-upload';
import { listingPanoramaPoints } from '@/lib/media';
import { utilityIcon, utilityValues } from '@/lib/utilities';
import { googleMapsDirectionsUrl } from '@/lib/directions';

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
  private readonly actionNote = qs<HTMLElement>('#detail-action-note');
  private readonly quickEditButton = qs<HTMLButtonElement>('#detail-quick-edit');
  private readonly quickEditForm = qs<HTMLFormElement>('#property-quick-edit');
  private readonly cancelQuickEdit = qs<HTMLButtonElement>('#cancel-quick-edit');
  private readonly archiveButton = qs<HTMLButtonElement>('#archive-listing');
  private readonly editPlotButton = qs<HTMLButtonElement>('#edit-plot-points');
  private readonly editPlotNote = qs<HTMLElement>('#edit-plot-note');
  private stopBoundaryEdit = (): void => {};
  private editedPolygon?: Property['polygon'];
  private editedImages: PropertyImage[] = [];
  private editedPanoramas: PanoramaPoint[] = [];
  private panoramaMapEditing = false;
  private stopPanoramaEdit = (): void => {};

  private note(message: string): void {
    this.actionNote.textContent = message;
    this.actionNote.hidden = false;
  }

  private readonly reportPanel = qs<HTMLElement>('#detail-report-panel');

  open(property: Property, hasRoutes: boolean, onRoute: () => Promise<boolean>, onLayout: () => boolean, onPanorama: () => boolean, onMedia: (request: MediaRequest) => void, onReport: (property: Property, reason: string) => void, onUpdate: (property: Property, patch: PropertyPatch) => Promise<Property | undefined>, onStartBoundaryEdit: (points: Property['polygon'], onChange: (points: Property['polygon']) => void) => void, onStopBoundaryEdit: () => void, onStartPanoramaEdit: (points: PanoramaPoint[], onChange: (points: PanoramaPoint[]) => void) => void, onStopPanoramaEdit: () => void): void {
    const values: Record<string, string> = { '#property-title': property.title, '#property-address': property.address, '#property-area': property.area,
      '#property-price': new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP', maximumFractionDigits: 0 }).format(property.price),
      '#property-status': property.status,
      '#property-description': property.description || 'No description supplied.' };
    Object.entries(values).forEach(([selector, value]) => { qs<HTMLElement>(selector).textContent = value; });
    qs<HTMLElement>('#collapsed-property-title').textContent = property.title;
    qs<HTMLElement>('#property-utilities').replaceChildren(
      ...Object.entries(property.utilities || {})
        .map(([name, value]) => row(name, utilityValues(value)))
        .filter((node): node is HTMLElement => node !== null),
    );
    this.renderCover(property, onMedia);
    this.renderPanorama(property, onMedia);
    qs<HTMLElement>('#property-media').replaceChildren(...mediaActions.flatMap((item) => {
      const button = mediaButton(item, property, hasRoutes, onRoute, onLayout, onPanorama, onMedia);
      return button ? [button] : [];
    }));
    this.actionNote.hidden = true; this.actionNote.textContent = '';
    this.reportPanel.hidden = true;
    this.setEditing(false);
    this.quickEditButton.hidden = !can(getSession(), 'edit-listing');
    this.reportButton.hidden = can(getSession(), 'review-listing');
    this.fillQuickEdit(property);
    this.editedPolygon = undefined;
    this.editedImages = [...(property.media?.images ?? [])].sort((a, b) => a.order - b.order);
    this.renderPhotoEditor();
    this.editedPanoramas = listingPanoramaPoints(property);
    this.panoramaMapEditing = false;
    this.stopBoundaryEdit = onStopBoundaryEdit;
    this.stopPanoramaEdit = onStopPanoramaEdit;
    const updatePanoramas = (points: PanoramaPoint[]) => {
      const entered = new Map(this.readPanoramaEditor(false).map((point) => [point.id, point]));
      this.editedPanoramas = points.map((point) => {
        const saved = entered.get(point.id);
        return saved ? { ...point, title: saved.title, url: saved.url } : point;
      });
      this.renderPanoramaEditor(this.editedPanoramas, (id) => {
        updatePanoramas(this.editedPanoramas.filter((point) => point.id !== id));
        if (this.panoramaMapEditing) onStartPanoramaEdit(this.editedPanoramas, updatePanoramas);
      });
    };
    updatePanoramas(this.editedPanoramas);
    qs<HTMLButtonElement>('#add-360-point').onclick = () => {
      this.editedPanoramas = this.readPanoramaEditor(false);
      this.panoramaMapEditing = true;
      onStopBoundaryEdit();
      onStartPanoramaEdit(this.editedPanoramas, updatePanoramas);
      qs<HTMLElement>('#quick-edit-360-note').textContent = 'Click the map to add white circles. Drag a circle to move it.';
    };
    this.quickEditButton.onclick = () => this.setEditing(true);
    this.cancelQuickEdit.onclick = () => { onStopBoundaryEdit(); onStopPanoramaEdit(); this.setEditing(false); };
    this.archiveButton.onclick = async () => {
      if (!window.confirm(`Archive “${property.title}”? It will be hidden from the public map.`)) return;
      this.archiveButton.disabled = true;
      try {
        const archived = await onUpdate(property, { review: 'suspended' });
        if (archived) {
          this.close();
          return;
        }
        this.note('This listing could not be archived.');
      } finally {
        this.archiveButton.disabled = false;
      }
    };
    this.editPlotButton.onclick = () => {
      onStartBoundaryEdit(property.polygon, (points) => {
        this.editedPolygon = points;
        this.editPlotNote.textContent = `${points.length} plot points. Drag a corner or press a plus between corners.`;
      });
      this.editPlotButton.classList.add('is-active');
      this.editPlotButton.textContent = 'Editing plot points';
      this.editPlotNote.textContent = `${property.polygon.length} plot points. Drag a corner or press a plus between corners.`;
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
        const nextOrder = this.editedImages.length + 1;
        const polygon = this.editedPolygon;
        const updated = await onUpdate(property, {
          title: text(form, 'title'),
          address: text(form, 'address'),
          area: text(form, 'area'),
          price,
          status: text(form, 'status') as ListingStatus,
          description: text(form, 'description') || undefined,
          media: {
            ...property.media,
            images: [...this.editedImages, ...uploadedImages.map((url, index) => ({ url, title: files[index]?.name.replace(/\.[^.]+$/, '') || `Photo ${nextOrder + index}`, order: nextOrder + index }))],
            panoramaPoints: this.readPanoramaEditor(),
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
        onStopPanoramaEdit();
        this.open(updated, hasRoutes, onRoute, onLayout, onPanorama, onMedia, onReport, onUpdate, onStartBoundaryEdit, onStopBoundaryEdit, onStartPanoramaEdit, onStopPanoramaEdit);
        this.note('Listing changes saved.');
      } catch (error) {
        this.note(error instanceof Error ? error.message : 'The listing could not be saved.');
      } finally {
        if (submit) submit.disabled = false;
      }
    };
    this.reportButton.setAttribute('aria-expanded', 'false');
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
    if (imageInput instanceof HTMLInputElement) {
      imageInput.value = '';
      imageInput.onchange = () => {
        const selected = imageInput.files?.length ?? 0;
        const saved = this.editedImages.length;
        qs<HTMLElement>('#quick-edit-image-count').textContent = `${saved} saved. ${selected ? `${selected} new ${selected === 1 ? 'photo' : 'photos'} ready to add.` : 'Choose photos to add more.'}`;
      };
    }
    const imageCount = property.media?.images?.length ?? 0;
    qs<HTMLElement>('#quick-edit-image-count').textContent = imageCount ? `${imageCount} saved ${imageCount === 1 ? 'image' : 'images'}. New uploads will be added.` : 'No saved images.';
  }

  private setEditing(editing: boolean): void {
    this.scroller.classList.toggle('is-quick-editing', editing);
    this.quickEditForm.hidden = !editing;
    this.quickEditButton.hidden = editing || !can(getSession(), 'edit-listing');
    if (!editing) {
      this.stopPanoramaEdit();
      this.panoramaMapEditing = false;
      this.editPlotButton.classList.remove('is-active');
      this.editPlotButton.replaceChildren(phosphorIcon('polygon'), document.createTextNode('Edit plot points'));
      this.editPlotNote.textContent = 'Move corners or press a plus between corners to add a point.';
      this.editedPolygon = undefined;
    }
    const title = this.quickEditForm.elements.namedItem('title');
    if (editing && title instanceof HTMLInputElement) title.focus();
  }

  private renderPhotoEditor(): void {
    const list = qs<HTMLElement>('#quick-edit-photo-list');
    const total = this.editedImages.length;
    list.replaceChildren(...this.editedImages.map((photo, index) => {
      const row = document.createElement('div');
      row.className = 'photo-edit-row';
      const preview = document.createElement('img');
      preview.src = photo.url;
      preview.alt = '';
      preview.loading = 'lazy';
      const content = document.createElement('div');
      content.className = 'photo-edit-content';
      const label = document.createElement('label');
      label.textContent = index === 0 ? 'Photo name, cover photo' : `Photo ${index + 1} name`;
      const input = document.createElement('input');
      input.value = photo.title;
      input.maxLength = 100;
      input.addEventListener('input', () => {
        this.editedImages[index] = { ...this.editedImages[index], title: input.value };
      });
      label.append(input);
      const actions = document.createElement('div');
      actions.className = 'photo-edit-actions';
      const up = photoMoveButton('arrow-up', `Move ${photo.title || `photo ${index + 1}`} up`, 'Up', index === 0, () => this.movePhoto(index, -1));
      const down = photoMoveButton('arrow-down', `Move ${photo.title || `photo ${index + 1}`} down`, 'Down', index === total - 1, () => this.movePhoto(index, 1));
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'photo-edit-remove';
      remove.append(phosphorIcon('trash'), document.createTextNode('Remove'));
      remove.setAttribute('aria-label', `Remove ${photo.title || `photo ${index + 1}`}`);
      remove.onclick = () => {
        this.editedImages.splice(index, 1);
        this.normalizePhotoOrder();
        this.renderPhotoEditor();
      };
      actions.append(up, down, remove);
      content.append(label, actions);
      row.append(preview, content);
      return row;
    }));
    const count = qs<HTMLElement>('#quick-edit-image-count');
    count.textContent = total ? `${total} saved ${total === 1 ? 'photo' : 'photos'}. The first photo is the cover.` : 'No saved photos. Add one below.';
  }

  private movePhoto(index: number, change: -1 | 1): void {
    const next = index + change;
    if (next < 0 || next >= this.editedImages.length) return;
    [this.editedImages[index], this.editedImages[next]] = [this.editedImages[next], this.editedImages[index]];
    this.normalizePhotoOrder();
    this.renderPhotoEditor();
  }

  private normalizePhotoOrder(): void {
    this.editedImages = this.editedImages.map((photo, index) => ({ ...photo, order: index + 1 }));
  }

  private renderPanoramaEditor(points: PanoramaPoint[], onRemove: (id: string) => void): void {
    const list = qs<HTMLElement>('#quick-edit-360-list');
    list.replaceChildren(...points.map((point, index) => {
      const row = document.createElement('div');
      row.className = 'panorama-edit-row';
      row.dataset.panoramaId = point.id;
      const titleLabel = document.createElement('label');
      titleLabel.textContent = `360 view ${index + 1} title`;
      const title = document.createElement('input');
      title.name = `panorama-title-${point.id}`;
      title.value = point.title;
      title.placeholder = 'Front gate';
      titleLabel.append(title);
      const urlLabel = document.createElement('label');
      urlLabel.textContent = 'Embedded 360 link';
      const url = document.createElement('input');
      url.type = 'url';
      url.name = `panorama-url-${point.id}`;
      url.value = point.url;
      url.placeholder = 'https://...';
      urlLabel.append(url);
      const coordinates = document.createElement('p');
      coordinates.className = 'panorama-edit-coordinates';
      coordinates.textContent = `${point.coordinates[0].toFixed(6)}, ${point.coordinates[1].toFixed(6)}`;
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'panorama-edit-remove';
      remove.textContent = 'Remove';
      remove.setAttribute('aria-label', `Remove 360 view ${index + 1}`);
      remove.onclick = () => onRemove(point.id);
      row.append(titleLabel, urlLabel, coordinates, remove);
      return row;
    }));
  }

  private readPanoramaEditor(onlyComplete = true): PanoramaPoint[] {
    return this.editedPanoramas.flatMap((point, index) => {
      const row = this.quickEditForm.querySelector<HTMLElement>(`[data-panorama-id="${CSS.escape(point.id)}"]`);
      const title = row?.querySelector<HTMLInputElement>(`[name="panorama-title-${CSS.escape(point.id)}"]`)?.value.trim() || point.title || `360 view ${index + 1}`;
      const url = row?.querySelector<HTMLInputElement>(`[name="panorama-url-${CSS.escape(point.id)}"]`)?.value.trim() || point.url || '';
      return !onlyComplete || url ? [{ ...point, title, url }] : [];
    });
  }

  private renderCover(property: Property, onMedia: (request: MediaRequest) => void): void {
    const images = [...(property.media?.images ?? [])].sort((a, b) => a.order - b.order);
    const cover = qs<HTMLElement>('#property-cover');
    if (images.length === 0) {
      cover.hidden = true;
      return;
    }
    const first = images[0];
    const image = qs<HTMLImageElement>('#property-cover-image');
    image.src = first.url;
    image.alt = first.title || property.title;
    const openGallery = () => onMedia({
      title: property.title,
      type: 'gallery',
      urls: images.map((item) => item.url),
      captions: images.map((item) => item.title),
      isExample: property.id.startsWith('property-'),
    });
    qs<HTMLButtonElement>('#property-cover-button').onclick = openGallery;
    const more = qs<HTMLButtonElement>('#property-cover-more');
    more.onclick = openGallery;
    more.hidden = images.length <= 1;
    qs<HTMLElement>('#property-cover-more-label').textContent =
      `View ${images.length} ${images.length === 1 ? 'photo' : 'photos'}`;
    cover.hidden = false;
  }

  private renderPanorama(property: Property, onMedia: (request: MediaRequest) => void): void {
    const list = qs<HTMLElement>('#property-panorama-list');
    const empty = qs<HTMLElement>('#property-panorama-empty');
    const points = listingPanoramaPoints(property);
    list.replaceChildren();
    empty.hidden = points.length > 0;
    points.forEach((point) => {
      const button = document.createElement('button');
      button.type = 'button';
      const icon = document.createElement('span');
      icon.className = 'panorama-list-icon';
      icon.append(phosphorIcon('globe-hemisphere-west'));
      const copy = document.createElement('span');
      copy.className = 'panorama-list-copy';
      const title = document.createElement('strong');
      title.textContent = point.title;
      const action = document.createElement('small');
      action.textContent = 'Open 360 view';
      copy.append(title, action);
      button.append(icon, copy, phosphorIcon('caret-right'));
      button.onclick = () => onMedia({ title: point.title, type: 'panorama', url: point.url, isExample: property.id.startsWith('property-') });
      list.append(button);
    });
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

function photoMoveButton(icon: string, ariaLabel: string, textLabel: string, disabled: boolean, onClick: () => void): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.disabled = disabled;
  button.setAttribute('aria-label', ariaLabel);
  button.append(phosphorIcon(icon), document.createTextNode(textLabel));
  button.onclick = onClick;
  return button;
}

function row(name: string, values: string[]): HTMLElement | null {
  if (values.length === 0) return null;
  const wrap = document.createElement('div');
  wrap.className = 'utility-row';
  const dt = document.createElement('dt');
  dt.append(phosphorIcon(utilityIcon(name)));
  const label = document.createElement('span');
  label.textContent = name;
  dt.append(label);
  const dd = document.createElement('dd');
  dd.className = 'utility-chips';
  dd.append(
    ...values.map((value) => {
      const chip = document.createElement('span');
      chip.className = 'utility-chip';
      chip.textContent = value;
      return chip;
    }),
  );
  wrap.append(dt, dd);
  return wrap;
}
function mediaButton(item: MediaAction, property: Property, hasRoutes: boolean, onRoute: () => Promise<boolean>, onLayout: () => boolean, onPanorama: () => boolean, onMedia: (request: MediaRequest) => void): HTMLButtonElement | HTMLAnchorElement | null {
  if (item.type === 'route' && !hasRoutes) return null;
  if (item.type === 'panorama' && listingPanoramaPoints(property).length === 0) return null;
  const value = item.key ? property.media?.[item.key] : undefined;
  const available = Array.isArray(value) ? value.length > 0 : Boolean(value);
  if (item.type === 'media' && !available) return null;
  if (item.type === 'directions') {
    const link = document.createElement('a');
    link.className = 'feature-button feature-directions';
    link.href = googleMapsDirectionsUrl(property.coordinates);
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.setAttribute('aria-label', `Get directions to ${property.title} in Google Maps`);
    const label = document.createElement('span');
    label.textContent = item.label;
    link.append(phosphorIcon(item.icon), label);
    return link;
  }
  const button = document.createElement('button'); button.type = 'button'; button.className = `feature-button feature-${item.key ?? item.type}`;
  const label = document.createElement('span'); label.textContent = item.label; button.append(phosphorIcon(item.icon), label);
  if (item.type === 'route') { button.setAttribute('aria-pressed', 'false'); button.addEventListener('click', async () => { button.disabled = true; const active = await onRoute(); button.disabled = false; button.classList.toggle('is-active', active); button.setAttribute('aria-pressed', String(active)); }); return button; }
  if (item.type === 'layout' || item.type === 'panorama') { button.setAttribute('aria-pressed', 'false'); button.addEventListener('click', () => { const active = item.type === 'layout' ? onLayout() : onPanorama(); button.classList.toggle('is-active', active); button.setAttribute('aria-pressed', String(active)); }); return button; }
  button.addEventListener('click', () => onMedia({
    title: `${property.title} — ${item.label}`,
    type: item.mediaType!,
    url: typeof value === 'string' ? value : undefined,
    urls: Array.isArray(value)
      ? value.flatMap((entry) => typeof entry === 'string' ? [entry] : 'url' in entry ? [entry.url] : [])
      : undefined,
    isExample: property.id.startsWith('property-'),
  }));
  return button;
}
