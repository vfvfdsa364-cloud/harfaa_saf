import assert from "node:assert/strict";
import test from "node:test";
import { holdBecauseOpenJob, isDeleteScope, jobIsOpen, retainedNote, scopeLabel } from "./deletion-policy.ts";

test("deletion scopes stay explicit and never default to a 90-day wipe", () => {
  assert.equal(isDeleteScope("account"), true);
  assert.equal(isDeleteScope("messages"), true);
  assert.equal(isDeleteScope("national"), false);
  assert.match(scopeLabel("profile"), /دون إغلاق الحساب/);
  assert.match(retainedNote("account"), /5 سنوات/);
  assert.match(retainedNote("account"), /7 أيام/);
  assert.doesNotMatch(retainedNote("account"), /90/);
  assert.equal(jobIsOpen("accepted"), true);
  assert.equal(jobIsOpen("done"), false);
  assert.equal(jobIsOpen("cancelled"), false);
  assert.match(holdBecauseOpenJob(), /طلب جارٍ/);
});
