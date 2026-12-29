/** Distances and point-in-area tests on longitude and latitude. */

import type { AreaCollection, MultiPolygon, Point, Polygon } from "../types.ts";

const EARTH_DIAMETER_KM = 12742;
const RADIANS = Math.PI / 180;

/** Great-circle distance in kilometres (haversine formula). */
export function distance(a: Point, b: Point) {
  const h =
    Math.sin(((b.lat - a.lat) * RADIANS) / 2) ** 2 +
    Math.cos(a.lat * RADIANS) *
      Math.cos(b.lat * RADIANS) *
      Math.sin(((b.lon - a.lon) * RADIANS) / 2) ** 2;
  return EARTH_DIAMETER_KM * Math.asin(Math.sqrt(h));
}

/** The longest round distance that fits: 1, 2 or 5 times a power of ten. */
export function roundDistance(longest: number) {
  const magnitude = 10 ** Math.floor(Math.log10(longest));
  const multiple = [5, 2, 1].find((size) => size * magnitude <= longest) ?? 1;
  return multiple * magnitude;
}

/** The closest items to a point, nearest first. */
export function nearest<Item extends Point>(
  point: Point,
  items: Item[],
  count: number = 1,
): { item: Item; km: number }[] {
  return items
    .map((item) => ({ item, km: distance(point, item) }))
    .sort((a, b) => a.km - b.km)
    .slice(0, count);
}

/** Ray casting: a point is inside if a line drawn from it crosses the ring an odd number of times. */
function isInRing({ lon, lat }: Point, ring: number[][]) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [lonA, latA] = ring[i];
    const [lonB, latB] = ring[j];
    const crosses = latA > lat !== latB > lat;
    if (crosses && lon < ((lonB - lonA) * (lat - latA)) / (latB - latA) + lonA) inside = !inside;
  }
  return inside;
}

export function contains(geometry: Polygon | MultiPolygon, point: Point) {
  const polygons = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
  return polygons.some(
    ([outline, ...holes]) =>
      isInRing(point, outline) && !holes.some((hole) => isInRing(point, hole)),
  );
}

/** Details of the first area that contains the point. */
export function findArea<Properties>(
  areas: AreaCollection<Properties>,
  point: Point,
): Properties | null {
  return areas.features.find(({ geometry }) => contains(geometry, point))?.properties ?? null;
}
