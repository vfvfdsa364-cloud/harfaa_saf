import { IRAQ_LANDMARKS } from "@/lib/passenger-fare";
import { mapsNav, validPoint, wazeNav, type Point } from "@/lib/geo";

export function destinationLabel(note: string, area = "") {
  const match = String(note ?? "").match(/الوجهة:\s*([^·\n]+)/);
  const fromNote = match?.[1]?.trim() ?? "";
  return fromNote || String(area ?? "").trim();
}

export function pointFromPlaceLabel(label: string): Point | null {
  const text = String(label ?? "").trim();
  if (!text) return null;
  const coords = text.match(/(-?\d{1,3}\.\d+)\s*[,،]\s*(-?\d{1,3}\.\d+)/);
  if (coords) {
    const pin = validPoint(coords[1], coords[2]);
    if (pin) return pin;
  }
  const exact = IRAQ_LANDMARKS.find((place) => place.name === text);
  if (exact) return exact.point;
  if (text.length < 4) return null;
  return IRAQ_LANDMARKS.find((place) => text.startsWith(place.name) || place.name.startsWith(text))?.point ?? null;
}

/** وجهة التنفيذ المحفوظة. لا تُستبدل بموقع الكابتن ولا بموقع الزبون الحالي ولا بمركز المدينة. */
export function rideDropoff(job: {
  destLat?: number | null;
  destLng?: number | null;
  note?: string;
  area?: string;
}): Point | null {
  const saved = validPoint(job.destLat, job.destLng);
  if (saved) return saved;
  const labeled = pointFromPlaceLabel(destinationLabel(job.note ?? "", job.area ?? ""));
  if (labeled) return labeled;
  const embedded = String(job.note ?? "").match(/إحداثيات الوجهة:\s*(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)/);
  return embedded ? validPoint(embedded[1], embedded[2]) : null;
}

export function ridePickup(job: {
  pinned?: boolean;
  lat?: number | null;
  lng?: number | null;
  deviceLat?: number | null;
  deviceLng?: number | null;
}): Point | null {
  return (job.pinned ? validPoint(job.lat, job.lng) : null) ?? validPoint(job.lat, job.lng) ?? validPoint(job.deviceLat, job.deviceLng);
}

export function wazeIntent(to: Point, fallback: string) {
  const query = `ll=${to.lat},${to.lng}&navigate=yes`;
  return `intent://waze.com/ul?${query}#Intent;scheme=https;package=com.waze;S.browser_fallback_url=${encodeURIComponent(fallback)};end`;
}

function topWindow() {
  return window.top ?? window;
}

/** نقرة المستخدم على رابط حقيقي. المتصفح يمنع intent إذا تغيّر location من سكربت. */
function clickHref(href: string) {
  const link = document.createElement("a");
  link.href = href;
  link.rel = "noopener noreferrer";
  document.body.appendChild(link);
  link.click();
  link.remove();
}

/** يفتح ويز على الوجهة. إذا بقي التطبيق ظاهراً ينتقل إلى خرائط جوجل. لا يغيّر حالة الطلب. */
export function openRideNav(to: Point) {
  const maps = mapsNav(to);
  const waze = wazeNav(to);
  const android = typeof navigator !== "undefined" && /android/i.test(navigator.userAgent || "");
  if (!android) {
    topWindow().location.assign(waze);
    return;
  }
  clickHref(wazeIntent(to, maps));
  window.setTimeout(() => {
    if (document.visibilityState === "visible") topWindow().location.assign(maps);
  }, 700);
}

export function openMaps(to: Point) {
  topWindow().location.assign(mapsNav(to));
}

export { mapsNav, wazeNav };
