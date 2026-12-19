import assert from "node:assert/strict";
import test from "node:test";
import { allowPassengerFareUpdate, destinationsDiffer } from "./ride-dest.ts";

test("a new destination is not the same as an empty one", () => {
  assert.equal(destinationsDiffer(null, null, 33.3045, 44.4267), true);
  assert.equal(destinationsDiffer(33.3045, 44.4267, 33.3045, 44.4267), false);
  assert.equal(destinationsDiffer(33.3152, 44.3661, 33.3152, 44.3661), false);
});

test("passenger fare follows the destination only before the ride starts", () => {
  const base = {
    fromCaptain: false,
    tradeId: "car-taxi",
    prevLat: null,
    prevLng: null,
    nextLat: 33.3045,
    nextLng: 44.4267,
    nextQuote: 8000,
  };
  assert.equal(allowPassengerFareUpdate(base), true);
  assert.equal(allowPassengerFareUpdate({ ...base, workAt: Date.now() }), false);
  assert.equal(allowPassengerFareUpdate({ ...base, fromCaptain: true }), false);
  assert.equal(allowPassengerFareUpdate({ ...base, tradeId: "plumber" }), false);
  assert.equal(allowPassengerFareUpdate({ ...base, nextQuote: 500 }), false);
  assert.equal(allowPassengerFareUpdate({ ...base, prevLat: 33.3045, prevLng: 44.4267 }), false);
});
