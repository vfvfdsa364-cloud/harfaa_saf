import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { mapsNav, wazeNav } from "./geo.ts";
import { destinationLabel, pointFromPlaceLabel, rideDropoff, ridePickup, wazeIntent } from "./ride-nav.ts";

const PICKUP = { lat: 33.3152, lng: 44.3661 };
const KARRADA = { lat: 33.3045, lng: 44.4267 };

test("destination button uses the saved dropoff, not the pickup or the city center", () => {
  const job = {
    lat: PICKUP.lat,
    lng: PICKUP.lng,
    deviceLat: 33.1,
    deviceLng: 44.1,
    note: "الانطلاق: موقعي المحفوظ · الوجهة: الكرادة · المسافة: 9.2 كم",
    area: "الكرادة",
    cityId: "baghdad",
  };
  const drop = rideDropoff(job);
  assert.ok(drop);
  assert.equal(drop.lat, KARRADA.lat);
  assert.equal(drop.lng, KARRADA.lng);
  assert.notEqual(drop.lat, PICKUP.lat);
  assert.match(wazeNav(drop), /33\.3045,44\.4267/);
  assert.match(mapsNav(drop), /33\.3045,44\.4267/);
  assert.match(wazeIntent(drop, mapsNav(drop)), /intent:\/\/waze\.com\/ul\?ll=33\.3045,44\.4267/);
  assert.match(wazeIntent(drop, mapsNav(drop)), /scheme=https;package=com\.waze/);
  assert.match(decodeURIComponent(wazeIntent(drop, mapsNav(drop))), /google\.com\/maps/);
});

test("saved destination coordinates win over the neighborhood name", () => {
  const exact = { lat: 33.30111, lng: 44.42111 };
  const drop = rideDropoff({
    destLat: exact.lat,
    destLng: exact.lng,
    note: "الوجهة: الكرادة",
    area: "الكرادة",
  });
  assert.deepEqual(drop, exact);
});

test("a custom map pin in the note is used, and a missing pin does not invent a city center", () => {
  assert.deepEqual(pointFromPlaceLabel("نقطة محددة على الخريطة (33.2701, 44.3902)"), { lat: 33.2701, lng: 44.3902 });
  assert.equal(rideDropoff({ note: "الانطلاق: البيت", area: "" }), null);
  assert.equal(destinationLabel("الانطلاق: موقعي · الوجهة: المنصور · المسافة: 4 كم", ""), "المنصور");
});

test("pickup stays the customer pin and is not the dropoff", () => {
  const pickup = ridePickup({ pinned: true, lat: 33.2, lng: 44.2, deviceLat: 33.9, deviceLng: 44.9 });
  assert.deepEqual(pickup, { lat: 33.2, lng: 44.2 });
  const drop = rideDropoff({ note: "الوجهة: مطار بغداد الدولي", lat: 33.2, lng: 44.2 } as { note: string });
  assert.equal(drop?.lat, 33.2625);
});

test("the live destination control opens navigation and does not change the job", () => {
  const screen = readFileSync(new URL("../captain/job.tsx", import.meta.url), "utf8");
  assert.match(screen, /openRideNav\(dropoff\)/);
  assert.match(screen, /لا توجد إحداثيات صالحة للوجهة/);
  assert.doesNotMatch(screen, /wazeNav\(house \?\? cityPoint/);
});
