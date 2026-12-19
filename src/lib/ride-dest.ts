import { validPoint } from "@/lib/geo";
import { distanceFareTrade } from "@/lib/order-status";

export const DESTINATION_LATER = "تُحدد بعد الركوب";

export function destinationsDiffer(
  prevLat?: number | null,
  prevLng?: number | null,
  nextLat?: number | null,
  nextLng?: number | null,
) {
  const next = validPoint(nextLat, nextLng);
  if (!next) return false;
  const prev = validPoint(prevLat, prevLng);
  if (!prev) return true;
  return Math.abs(prev.lat - next.lat) > 0.0002 || Math.abs(prev.lng - next.lng) > 0.0002;
}

/** الكروة تتغير مع الوجهة قبل بدء الرحلة فقط، ومن الزبون، لا من إعادة بث الكابتن. */
export function allowPassengerFareUpdate(input: {
  fromCaptain: boolean;
  workAt?: number | null;
  tradeId?: string;
  prevLat?: number | null;
  prevLng?: number | null;
  nextLat?: number | null;
  nextLng?: number | null;
  nextQuote?: number | null;
}) {
  if (input.fromCaptain || input.workAt) return false;
  if (!distanceFareTrade(input.tradeId)) return false;
  if (!destinationsDiffer(input.prevLat, input.prevLng, input.nextLat, input.nextLng)) return false;
  return typeof input.nextQuote === "number" && Number.isFinite(input.nextQuote) && input.nextQuote >= 1000;
}
