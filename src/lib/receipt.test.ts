import assert from "node:assert/strict";
import test from "node:test";
import { receiptFace, receiptRows } from "./receipt";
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

function rowsOf(extra: Partial<Payment> = {}) {
  return new Map(receiptRows(sample(extra)));
}

test("taxi receipt is a distance trip and hides the customer phone", () => {
  const face = receiptFace(sample());
  const rows = rowsOf();
  assert.equal(face.title, "وصل مشوار · سائق تكسي");
  assert.equal(face.kind, "ride");
  assert.match(face.system, /المسافة/);
  assert.equal(rows.get("الزبون"), "أبو علي");
  assert.equal(rows.get("الرمز التعريفي"), "CUS-K7M2NP");
  assert.equal(rows.get("نقطة الانطلاق"), "33.26222، 44.23456");
  assert.equal(rows.get("نقطة الوصول"), "33.31520، 44.36610");
  assert.equal(rows.get("السائق"), "صفاء");
  assert.equal(rows.get("هاتف السائق"), "07824283286");
  assert.equal(rows.get("الحرفة"), "سائق تكسي");
  assert.equal(rows.has("هاتف الزبون"), false);
  assert.equal(rows.has("الكابتن"), false);
  assert.equal([...rows.values()].some((value) => String(value).includes("07701112233")), false);
});

test("a site craft uses the work site, not a taxi route", () => {
  const face = receiptFace(sample({ tradeName: "plumb", destLat: null, destLng: null }));
  const rows = rowsOf({ tradeName: "plumb", destLat: null, destLng: null });
  assert.equal(face.kind, "craft");
  assert.equal(face.title, "وصل عمل · سباكة");
  assert.match(face.system, /زيارة/);
  assert.equal(rows.get("موقع العمل"), "33.26222، 44.23456");
  assert.equal(rows.has("نقطة الانطلاق"), false);
  assert.equal(rows.has("نقطة الوصول"), false);
  assert.equal(rows.get("الحرفي"), "صفاء");
  assert.equal(rows.get("الحرفة"), "سباكة");
});

test("haul, delivery, food, and shop bookings keep their own words", () => {
  const truck = receiptFace(sample({ tradeName: "truck-flat" }));
  assert.equal(truck.kind, "haul");
  assert.equal(truck.fromLabel, "نقطة التحميل");
  assert.equal(truck.toLabel, "نقطة التفريغ");

  const gas = receiptFace(sample({ tradeName: "gas" }));
  assert.equal(gas.kind, "deliver");
  assert.equal(gas.fromLabel, "نقطة الاستلام");
  assert.equal(gas.toLabel, "نقطة التسليم");
  assert.equal(gas.party, "الموصّل");

  const food = receiptFace(sample({ tradeName: "cooking" }));
  assert.equal(food.kind, "order");
  assert.equal(food.party, "البائعة");
  assert.match(food.title, /طبخ منزلي/);

  const shop = receiptFace(sample({ tradeName: "barber" }));
  assert.equal(shop.kind, "book");
  assert.equal(shop.fromLabel, "موقع المحل");
  const home = receiptFace(sample({ tradeName: "barber", meet: "captain" }));
  assert.equal(home.fromLabel, "موقع الزبون");
  assert.match(home.system, /بيت الزبون/);
});

test("receipt leaves a dash when the name, code, or coordinates are missing", () => {
  const rows = rowsOf({ customerName: "  ", customerCode: "", customerPhone: "07709998877", pickupLat: null, pickupLng: null, destLat: null, destLng: null });
  assert.equal(rows.get("الزبون"), "—");
  assert.equal(rows.get("الرمز التعريفي"), "—");
  assert.equal(rows.get("نقطة الانطلاق"), "—");
  assert.equal(rows.get("نقطة الوصول"), "—");
  assert.equal(rows.has("هاتف الزبون"), false);
});
