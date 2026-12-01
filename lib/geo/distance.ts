// Great-circle distance, kept free of three.js so server pages can use it.
const D2R = Math.PI / 180;

export function haversine(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const R = 6371, dLa = (b.lat - a.lat) * D2R, dLo = (b.lon - a.lon) * D2R;
  const h = Math.sin(dLa / 2) ** 2 + Math.cos(a.lat * D2R) * Math.cos(b.lat * D2R) * Math.sin(dLo / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** The point `km` away from `p` on compass bearing `deg`. Flat-earth is fine at these ranges. */
export function offset(p: { lat: number; lon: number }, km: number, deg: number) {
  const b = deg * D2R;
  return { lat: p.lat + (km * Math.cos(b)) / 110.574, lon: p.lon + (km * Math.sin(b)) / (111.32 * Math.cos(p.lat * D2R)) };
}

export function kmLabel(km: number) {
  return km < 10 ? `${km.toFixed(1)} km` : `${Math.round(km)} km`;
}

/** "5.6 km from Mombasa", or "In Lamu" for a place in the hub town itself. */
export function fromLabel(km: number, town: string) {
  return km < 1 ? `In ${town}` : `${kmLabel(km)} from ${town}`;
}
