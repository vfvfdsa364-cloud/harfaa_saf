import test from "node:test";
import assert from "node:assert/strict";
import {
  evaluateCaptainIdentityForm,
  normalizeDigits,
  validateExplicitFullName,
} from "./captain-identity.ts";

test("auto-approves complete and explicit captain identity form without National ID", () => {
  const res = evaluateCaptainIdentityForm({
    fullName: "علي حسن كريم",
    tradeId: "electrician",
    cityId: "baghdad",
    address: "الكرادة الشرقية قرب ساحة كهرمانة",
    age: 34,
  });
  assert.equal(res.status, "AUTO_APPROVED");
  assert.deepEqual(res.issues, []);
  assert.equal(res.cleanFullName, "علي حسن كريم");
  assert.equal(res.cleanNationalId, "");
});

test("normalizes Arabic-Indic digits cleanly", () => {
  assert.equal(normalizeDigits("٣٤"), "34");
  assert.equal(normalizeDigits("٠٧٧٠١٢٣٤٥٦٧"), "07701234567");
});

test("sends form to NEEDS_REVIEW when name is short, fake, or required profile fields are missing", () => {
  const shortName = evaluateCaptainIdentityForm({
    fullName: "علي حسن",
    tradeId: "electrician",
    cityId: "baghdad",
    address: "المنصور",
    age: 28,
  });
  assert.equal(shortName.status, "NEEDS_REVIEW");
  assert.ok(shortName.issues.some((i) => i.includes("ثلاثياً")));

  const missingFields = evaluateCaptainIdentityForm({
    fullName: "كابتن حرفة تجريبي",
    tradeId: "",
    cityId: "",
    address: "",
    age: 15,
  });
  assert.equal(missingFields.status, "NEEDS_REVIEW");
  assert.ok(missingFields.issues.length >= 4);
  assert.equal(validateExplicitFullName("علي علي علي").ok, false);
});
