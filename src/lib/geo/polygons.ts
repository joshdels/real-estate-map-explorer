import type { Coordinate } from "@/lib/types";

const orientation = (a: Coordinate, b: Coordinate, c: Coordinate) =>
  Math.sign((b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]));

const onSegment = (a: Coordinate, b: Coordinate, point: Coordinate) =>
  point[0] >= Math.min(a[0], b[0]) && point[0] <= Math.max(a[0], b[0]) &&
  point[1] >= Math.min(a[1], b[1]) && point[1] <= Math.max(a[1], b[1]);

function segmentsIntersect(a: Coordinate, b: Coordinate, c: Coordinate, d: Coordinate): boolean {
  const abC = orientation(a, b, c);
  const abD = orientation(a, b, d);
  const cdA = orientation(c, d, a);
  const cdB = orientation(c, d, b);
  if (abC !== abD && cdA !== cdB) return true;
  return (abC === 0 && onSegment(a, b, c)) ||
    (abD === 0 && onSegment(a, b, d)) ||
    (cdA === 0 && onSegment(c, d, a)) ||
    (cdB === 0 && onSegment(c, d, b));
}

function contains(point: Coordinate, polygon: Coordinate[]): boolean {
  let inside = false;
  for (let index = 0, previous = polygon.length - 1; index < polygon.length; previous = index++) {
    const a = polygon[index];
    const b = polygon[previous];
    if ((a[0] > point[0]) !== (b[0] > point[0]) &&
      point[1] < ((b[1] - a[1]) * (point[0] - a[0])) / (b[0] - a[0]) + a[1]) inside = !inside;
  }
  return inside;
}

/** True when polygon interiors overlap or their edges touch. Coordinates are [latitude, longitude]. */
export function polygonsOverlap(first: Coordinate[], second: Coordinate[]): boolean {
  if (first.length < 3 || second.length < 3) return false;
  for (let a = 0; a < first.length; a += 1) {
    const aNext = (a + 1) % first.length;
    for (let b = 0; b < second.length; b += 1) {
      if (segmentsIntersect(first[a], first[aNext], second[b], second[(b + 1) % second.length])) return true;
    }
  }
  return contains(first[0], second) || contains(second[0], first);
}
