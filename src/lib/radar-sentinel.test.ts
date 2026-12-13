import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { sentinelClips, wavLooksPlayable } from "./radar-sentinel.ts";

test("قناة الرادار فيها همس خافت ورنة طلب عالية", () => {
  const clips = sentinelClips();
  assert.equal(wavLooksPlayable(clips.tickUrl), true);
  assert.equal(wavLooksPlayable(clips.alarmUrl), true);
  assert.notEqual(clips.tickUrl, clips.alarmUrl);
});

test("تنبيه الكابتن يبقي الرادار صاحياً حتى والشاشة مخفية", () => {
  const alarm = readFileSync(new URL("../components/captain-alarm.tsx", import.meta.url), "utf8");
  const chime = readFileSync(new URL("./chime.ts", import.meta.url), "utf8");
  assert.match(alarm, /setRadarSentinelWanted/);
  assert.match(alarm, /radarSentinelWanted\(\)/);
  assert.match(chime, /blastOrderAlarm/);
  assert.match(chime, /hushOrderAlarm/);
});
