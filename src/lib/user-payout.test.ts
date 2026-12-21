import assert from "node:assert/strict";
import test from "node:test";
import { quoteWithdraw, spendableBalance, userWithdrawDecision, userWithdrawNote } from "./user-payout.ts";

test("القابل للسحب هو رصيد المستخدم بعد المعلّق", () => {
  assert.equal(spendableBalance(20000, 5000), 15000);
  assert.equal(spendableBalance(1000, 1000), 0);
  assert.equal(spendableBalance(-100, 0), 0);
});

test("لا يُسحب أكثر من رصيد المستخدم", () => {
  assert.equal(userWithdrawDecision(15000, 999).ok, false);
  assert.equal(userWithdrawDecision(15000, 15000).ok, true);
  assert.equal(userWithdrawDecision(15000, 15001).reason, "over");
});

test("السحب يُكتب باسم المحفظة", () => {
  assert.equal(userWithdrawNote("zain"), "سحب إلى زين كاش");
  assert.equal(userWithdrawNote("asia"), "سحب إلى آسيا حوالة");
  assert.equal(userWithdrawNote("qi"), "سحب إلى سوبر كي");
  assert.match(userWithdrawNote("zain", 100, 4900), /100/);
});

test("أجر الشغل يُسحب بلا خصم والشحن غير المستخدم يُخصم ٢٪", () => {
  const wage = quoteWithdraw({ earned: 4500, idle: 50000, amount: 4500 });
  assert.equal(wage.ok, true);
  assert.equal(wage.fee, 0);
  assert.equal(wage.payout, 4500);
  const mixed = quoteWithdraw({ earned: 4500, idle: 50000, amount: 10000 });
  assert.equal(mixed.earnedPart, 4500);
  assert.equal(mixed.idlePart, 5500);
  assert.equal(mixed.fee, 110);
  assert.equal(mixed.payout, 9890);
  const idle = quoteWithdraw({ earned: 0, idle: 5000, amount: 5000 });
  assert.equal(idle.fee, 100);
  assert.equal(idle.payout, 4900);
});
