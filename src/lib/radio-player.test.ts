import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

test("راديو حرفة يبقى في غلاف التطبيق ولا يُطفأ عند مغادرة الصفحة", () => {
  const player = readFileSync("src/lib/radio-player.ts", "utf8");
  const root = readFileSync("src/routes/__root.tsx", "utf8");
  const sw = readFileSync("public/sw-register.js", "utf8");
  const studio = readFileSync("src/components/harfaa-radio-studio.tsx", "utf8");
  assert.match(player, /audioSession/);
  assert.match(player, /mediaSession/);
  assert.match(player, /harfaa-radio/);
  assert.match(player, /visibilitychange/);
  assert.match(player, /export function stopRadio/);
  assert.doesNotMatch(player, /visibilitychange[\s\S]{0,180}audio\?\.pause\(\)/);
  assert.match(root, /RadioLiveBar/);
  assert.match(sw, /harfaa-radio/);
  assert.match(studio, /toggleRadio/);
  assert.doesNotMatch(studio, /<audio/);
});
