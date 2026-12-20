import assert from "node:assert/strict";
import test from "node:test";
import { receiptRows } from "./receipt";
import type { Payment } from "./store";

function sample(extra: Partial<Payment> = {}): Payment {
  return {
    id: "DJIQ-TEST",
    makerId: "07824283286",
    makerName: "صفاء",
    makerPhone: "07824283286",
    tradeName: "car-taxi",
    cityName: "بغداد",
    area: "مطار بغداد الدولي",
    customerName: "أبو علي",
    customerPhone: "07701112233",
    customerCode: "CUS-K7M2NP",
    pickupLat: 33.26222,
    pickupLng: 44.23456,
    destLat: 33.3152,
    destLng: 44.3661,
    amount: 15000,
    method: "cash",
    reference: "DJIQ-TEST",
    note: "دُفع نقداً.",
    createdAt: 1766165820000,
    feeRate: 10,
    fee: 1500,
    captainNet: 13500,
    feeAccount: "",
    feeDeducted: true,
    requestId: "rproof0001",
    ...extra,
  };
}

test("receipt shows nickname, identity code, and both coordinates instead of the customer phone", () => {
  const rows = new Map(receiptRows(sample()));
  assert.equal(rows.get("الزبون"), "أبو علي");
  assert.equal(rows.get("الرمز التعريفي"), "CUS-K7M2NP");
  assert.equal(rows.get("نقطة الانطلاق"), "33.26222، 44.23456");
  assert.equal(rows.get("نقطة الوصول"), "33.31520، 44.36610");
  assert.equal(rows.has("هاتف الزبون"), false);
  assert.equal([...rows.values()].some((value) => String(value).includes("07701112233")), false);
  assert.equal(rows.get("هاتف الحرفي"), "07824283286");
});

test("receipt leaves a dash when the name, code, or coordinates are missing", () => {
  const rows = new Map(
    receiptRows(sample({ customerName: "  ", customerCode: "", customerPhone: "07709998877", pickupLat: null, pickupLng: null, destLat: null, destLng: null })),
  );
  assert.equal(rows.get("الزبون"), "—");
  assert.equal(rows.get("الرمز التعريفي"), "—");
  assert.equal(rows.get("نقطة الانطلاق"), "—");
  assert.equal(rows.get("نقطة الوصول"), "—");
  assert.equal(rows.has("هاتف الزبون"), false);
});
