import assert from "node:assert/strict";
import test from "node:test";
import { ORDER_RINGTONE_IDS, ringtoneHits } from "./order-ringtones.ts";

test("كل رنة طلب لها لحن مختلف", () => {
  const signatures = ORDER_RINGTONE_IDS.map((id) => ringtoneHits(id).map((hit) => `${hit.f}@${hit.at}`).join("|"));
  assert.equal(new Set(signatures).size, ORDER_RINGTONE_IDS.length);
  assert.deepEqual(ORDER_RINGTONE_IDS, ["warm-chime", "workshop-bells", "baghdad-breeze", "craft-pulse"]);
});
