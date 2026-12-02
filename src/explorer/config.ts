import type { Coordinate, MediaKind, PropertyMedia } from '@/lib/types';

export const config = Object.freeze({
  // ArcGIS returns a branded "map data not available" image at level 18 in
  // some Philippine areas. Stop at 17 and let MapLibre enlarge that last tile.
  title: 'Real Estate Map Explorer', center: [6.9552, 126.2165] as Coordinate, zoom: 14, maxZoom: 22, maxNativeZoom: 17,
  tileUrl: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', attribution: 'Imagery &copy; Esri',
  // Transparent reference overlay drawn on top of the imagery: roads and road names only.
  roadsUrl: 'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}',
});

export interface MediaAction { icon: string; label: string; type: 'media' | 'layout' | 'route' | 'panorama' | 'directions'; key?: keyof PropertyMedia; mediaType?: MediaKind }
export const mediaActions: readonly MediaAction[] = Object.freeze([
  { icon: 'cube-focus', label: '360 views', type: 'panorama' },
  { icon: 'polygon', label: 'Lot Layout', type: 'layout' },
  { icon: 'drone', label: 'Drone Aerial', type: 'media', key: 'aerialVideoUrl', mediaType: 'video' },
  { icon: 'person-simple-walk', label: 'Walkthrough', type: 'media', key: 'walkthroughVideoUrl', mediaType: 'video' },
  { icon: 'path', label: 'Routes', type: 'route' },
  { icon: 'navigation-arrow', label: 'Get directions', type: 'directions' },
]);
