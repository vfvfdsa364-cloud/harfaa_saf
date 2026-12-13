import assert from "node:assert/strict";
import test from "node:test";
import { RADIO_STATIONS, radioOrigins } from "./radio-stations.ts";
import { pageCsp } from "./security.ts";

test("بث الراديو https ومسموح في media-src", () => {
  const csp = pageCsp("abc");
  assert.match(csp, /media-src 'self' data: blob:/);
  for (const origin of radioOrigins()) assert.ok(csp.includes(origin), origin);
  for (const station of RADIO_STATIONS) {
    assert.equal(station.url.startsWith("https://"), true);
    assert.equal(station.url.includes("zeno.fm"), false);
    assert.equal(station.url.includes("radio.iq"), false);
  }
});
