import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { HARFAA_CHANNELS, isPlayableChannel, nextReconnectDelay, parseFavoriteIds } from "./channels.ts";
import { pageCsp } from "../security.ts";
import { HARFAA_RADIO_ENABLED } from "./flag.ts";

const INSULT = /رافض|نواصب|صفوي|كافر/;

test("إذاعة حرفة قناة لكل باب، والصوت الخارجي موثّق ومسموح", () => {
  assert.equal(HARFAA_RADIO_ENABLED, true);
  assert.equal(HARFAA_CHANNELS.length, 12);
  assert.equal(new Set(HARFAA_CHANNELS.map((channel) => channel.id)).size, 12);
  const csp = pageCsp("abc");
  for (const channel of HARFAA_CHANNELS) {
    assert.equal(INSULT.test(`${channel.name} ${channel.summary} ${channel.sourceNote}`), false, channel.id);
    if (!isPlayableChannel(channel)) {
      assert.equal(channel.streamUrl, undefined, channel.id);
      continue;
    }
    if (channel.streamUrl?.startsWith("/library/")) {
      assert.equal(channel.streamUrl.endsWith(".mp3"), true, channel.id);
      continue;
    }
    assert.equal(channel.streamUrl!.startsWith("https://"), true);
    assert.ok(channel.sourceName, channel.id);
    assert.ok(csp.includes(new URL(channel.streamUrl!).origin), channel.streamUrl);
  }
  assert.equal(
    HARFAA_CHANNELS.filter(isPlayableChannel).map((channel) => channel.id).join(),
    "quran,athkar,learn,maker-rights,customer-rights,environment,culture,news",
  );
});

test("المفضلة تتجاهل المعرّفات الغريبة وإعادة الربط تتوقف بعد ثلاث محاولات", () => {
  assert.deepEqual(parseFavoriteIds(JSON.stringify(["quran", "nope", "learn"])), ["quran", "learn"]);
  assert.deepEqual(parseFavoriteIds("not-json"), []);
  assert.equal(nextReconnectDelay(1), 2000);
  assert.equal(nextReconnectDelay(2), 4000);
  assert.equal(nextReconnectDelay(3), 8000);
  assert.equal(nextReconnectDelay(4), null);
});

test("مشغل الإذاعة لا يعمل وحده ويبقى مستقلاً عن الطلبات", () => {
  const player = readFileSync(new URL("./player.ts", import.meta.url), "utf8");
  const page = readFileSync(new URL("../../routes/radio.tsx", import.meta.url), "utf8");
  assert.match(player, /export function startDesk/);
  assert.match(player, /export function pauseDesk/);
  assert.match(player, /export function resumeDesk/);
  assert.match(player, /export function stopDesk/);
  assert.match(player, /HARFAA_RADIO_ENABLED/);
  assert.doesNotMatch(player, /from "@\/lib\/match/);
  assert.doesNotMatch(player, /from "@\/lib\/store/);
  assert.match(page, /createFileRoute\("\/radio"\)/);
  assert.match(page, /HARFAA_RADIO_ENABLED/);
});
