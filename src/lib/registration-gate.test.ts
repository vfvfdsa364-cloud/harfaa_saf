import test, { after, before } from "node:test";
import { resolve } from "node:path";
import { createServer, type ViteDevServer } from "vite";

type AccessServer = typeof import("./access.server");
type OwnerGuard = typeof import("./owner-guard.server");
type DbMod = typeof import("./db");
type RealNameMod = typeof import("./real-name");
type ReactStartServer = typeof import("@tanstack/react-start/server");

let vite: ViteDevServer;
let access: AccessServer;
let ownerGuard: OwnerGuard;
let dbMod: DbMod;
let realName: RealNameMod;
let createServerEntry: ReactStartServer["createServerEntry"];
let getResponseHeaders: ReactStartServer["getResponseHeaders"];
let ownerCookieHeader = "";
let prevOwnerPin: string | undefined;

const TEST_OWNER_PIN = "246810";
const CUST_KEY_1 = "cust_key_0123456789abcdef0123456789abcdef0123456789abcdef";
const CAP_KEY_1 = "capt_key_0123456789abcdef0123456789abcdef0123456789abcdef";
const CUST_KEY_REJ = "rej__key_0123456789abcdef0123456789abcdef0123456789abcdef";
const CUST_KEY_PEND = "pend_cust_0123456789abcdef0123456789abcdef0123456789abcdef";
const CAP_KEY_PEND = "pend_capt_0123456789abcdef0123456789abcdef0123456789abcdef";

async function runInRequest<T>(fn: () => Promise<T>, cookie = ""): Promise<{ data: T; setCookies: string[] }> {
  let out: T | undefined;
  let caught: unknown;
  let capturedCookies: string[] = [];
  const entry = createServerEntry({
    fetch: async () => {
      try {
        out = await fn();
        const rh = getResponseHeaders();
        const resHeaders = new Headers();
        rh.forEach((val, key) => resHeaders.set(key, val));
        const getSetCookie = (rh as Headers & { getSetCookie?: () => string[] }).getSetCookie;
        capturedCookies = typeof getSetCookie === "function" ? getSetCookie.call(rh) : [];
        return new Response("ok", { status: 200, headers: resHeaders });
      } catch (err) {
        caught = err;
        return new Response("err", { status: 500 });
      }
    },
  });
  const headers = new Headers({
    "user-agent": "HarfaaTestBrowser/1.0",
    "x-forwarded-proto": "https",
    "x-forwarded-for": "127.0.0.1",
  });
  if (cookie) headers.set("cookie", cookie);
  await entry.fetch(new Request("https://harfaa.com/_serverFn/test", { method: "POST", headers }));
  if (caught) throw caught;
  return { data: out as T, setCookies: capturedCookies };
}

import assert from "node:assert/strict";

before(async () => {
  prevOwnerPin = process.env.OWNER_INITIAL_PIN;
  process.env.OWNER_INITIAL_PIN = TEST_OWNER_PIN;

  vite = await createServer({
    configFile: false,
    resolve: {
      alias: {
        "@": resolve(process.cwd(), "src"),
      },
    },
    server: { middlewareMode: true },
    appType: "custom",
    logLevel: "silent",
  });

  const startServer = (await vite.ssrLoadModule("@tanstack/react-start/server")) as ReactStartServer;
  createServerEntry = startServer.createServerEntry;
  getResponseHeaders = startServer.getResponseHeaders;
  dbMod = (await vite.ssrLoadModule("/src/lib/db.ts")) as DbMod;
  access = (await vite.ssrLoadModule("/src/lib/access.server.ts")) as AccessServer;
  ownerGuard = (await vite.ssrLoadModule("/src/lib/owner-guard.server.ts")) as OwnerGuard;
  realName = (await vite.ssrLoadModule("/src/lib/real-name.ts")) as RealNameMod;

  await dbMod.ensureDbReady();
  const sql = await dbMod.getSql();
  const testPinHash = ownerGuard.hashPin(TEST_OWNER_PIN);
  await sql`
    insert into app_control (id, pin_hash)
    values (1, ${testPinHash})
    on conflict (id) do update set pin_hash = ${testPinHash}
  `;
  const loginRes = await runInRequest(() => ownerGuard.loginOwner(TEST_OWNER_PIN));
  ownerCookieHeader = loginRes.setCookies.map((item) => item.split(";")[0]).join("; ");
  assert.ok(ownerCookieHeader.includes("harfaa_owner_session="), "expected authenticated owner session cookie");
}, { timeout: 30_000 });

after(async () => {
  if (prevOwnerPin === undefined) delete process.env.OWNER_INITIAL_PIN;
  else process.env.OWNER_INITIAL_PIN = prevOwnerPin;
  if (vite) await vite.close();
});

const customerPhone = "07701234567";
const captainPhone = "07801234567";
const rejectedPhone = "07719998877";
const pendingCustomerPhone = "07705554433";
const pendingCaptainPhone = "07805554433";

let customerHarfaaCode = "";
let captainHarfaaCode = "";

  test("1. تسجيل زبون جديد وإرسال استمارته للوحة الفريق دون OTP أو تفعيل مسبق", async () => {
    assert.throws(() => realName.assertCustomerFullName("أحمد"), /الاسم الصريح والكامل/);
    assert.throws(() => realName.assertCustomerFullName("أحمد 123"), /أرقام/);

    const sent = await runInRequest(() =>
      access.sendAccessCode({
        phone: customerPhone,
        purpose: "customer",
        name: "أحمد كريم الجبوري",
        address: "العراق · بغداد",
        deviceKey: CUST_KEY_1,
        nationalityType: "iraqi",
      }),
    );

    assert.equal(sent.data.ok, true);
    assert.equal(sent.data.state, "pending");
    assert.match(sent.data.harfaaCode, /^HRF-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/);
    customerHarfaaCode = sent.data.harfaaCode;

    const sql = await dbMod.getSql();
    const smsCount = await sql<{ c: number }>`select count(*)::int as c from sms_codes`;
    assert.equal(smsCount[0]?.c, 0, "no OTP/SMS rows may be created");

    const members = await sql<{ phone: string }>`select phone from members where phone = ${customerPhone}`;
    assert.equal(members.length, 0, "customer must not exist in active members before team approval");

    const status = await runInRequest(() =>
      access.readDeskStatus({ phone: customerPhone, purpose: "customer", deviceKey: CUST_KEY_1 }),
    );
    assert.equal(status.data.state, "pending");

    const desk = await runInRequest(() => access.listDeskCodes(), ownerCookieHeader);
    const entry = desk.data.find((row) => row.phone === customerPhone && row.purpose === "customer");
    assert.ok(entry, "customer registration request must arrive in team dashboard");
    assert.equal(entry.review, "pending");
    assert.equal(entry.name, "أحمد كريم الجبوري");
    assert.equal(entry.harfaaCode, customerHarfaaCode);
  });

  test("2. اعتماد الزبون من لوحة الفريق وتفعيل صلاحياته وفتح واجهته عند إعادة الفتح", async () => {
    const approved = await runInRequest(
      () => access.approveDeskCode({ phone: customerPhone, purpose: "customer" }),
      ownerCookieHeader,
    );
    assert.equal(approved.data.ok, true);
    assert.equal(approved.data.role, "customer");
    assert.equal(approved.data.harfaaCode, customerHarfaaCode);

    const status = await runInRequest(() =>
      access.readDeskStatus({ phone: customerPhone, purpose: "customer", deviceKey: CUST_KEY_1 }),
    );
    assert.equal(status.data.state, "approved");
    assert.ok("code" in status.data && /^\d{6}$/.test(status.data.code));

    const confirmed = await runInRequest(() =>
      access.confirmAccessCode({
        phone: customerPhone,
        code: status.data.state === "approved" ? status.data.code : "",
        deviceKey: CUST_KEY_1,
        purpose: "customer",
      }),
    );
    assert.equal(confirmed.data.ok, true);
    assert.equal(confirmed.data.role, "customer");
    assert.ok(confirmed.setCookies.some((c) => c.startsWith("harfaa-account=")));

    const resumed = await runInRequest(() =>
      access.bootstrapDeviceAccount({ customerKey: CUST_KEY_1, captainKey: "" }),
    );
    assert.equal(resumed.data.customer?.status, "approved");
    assert.equal(resumed.data.customer?.role, "customer");
    assert.equal(resumed.data.customer?.phone, customerPhone);
    assert.equal(resumed.data.customer?.harfaaCode, customerHarfaaCode);

    const decisions = await runInRequest(() => access.listDeskDecisions(20), ownerCookieHeader);
    const log = decisions.data.find((d) => d.phone === customerPhone && d.purpose === "customer");
    assert.ok(log, "decision must be persisted in desk_decisions");
    assert.equal(log.decision, "approved");
    assert.ok(log.decidedAt > 0);
  });

  test("3. تسجيل كابتن جديد وإرسال استمارته كاملة للوحة الفريق دون OTP", async () => {
    const sent = await runInRequest(() =>
      access.sendAccessCode({
        phone: captainPhone,
        purpose: "captain",
        name: "حسين علي الربيعي",
        address: "كهرباء منازل · العمر 31 · خبرة 6 سنة · يتحمل العمل الشاق · بغداد",
        deviceKey: CAP_KEY_1,
        nationalityType: "iraqi",
      }),
    );
    assert.equal(sent.data.ok, true);
    assert.equal(sent.data.state, "pending");
    assert.match(sent.data.harfaaCode, /^HRF-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/);
    captainHarfaaCode = sent.data.harfaaCode;

    const sql = await dbMod.getSql();
    const smsCount = await sql<{ c: number }>`select count(*)::int as c from sms_codes`;
    assert.equal(smsCount[0]?.c, 0, "captain path must not create SMS/OTP codes");

    const members = await sql<{ phone: string }>`select phone from members where phone = ${captainPhone}`;
    assert.equal(members.length, 0, "captain must remain inactive until approved");

    const desk = await runInRequest(() => access.listDeskCodes(), ownerCookieHeader);
    const entry = desk.data.find((row) => row.phone === captainPhone && row.purpose === "captain");
    assert.ok(entry, "captain request must arrive in team dashboard");
    assert.equal(entry.review, "pending");
    assert.equal(entry.harfaaCode, captainHarfaaCode);
  });

  test("4. اعتماد الكابتن وتفعيل حسابه بصفة CAPTAIN حصراً وفتح واجهته عند إعادة التشغيل", async () => {
    const approved = await runInRequest(
      () => access.approveDeskCode({ phone: captainPhone, purpose: "captain" }),
      ownerCookieHeader,
    );
    assert.equal(approved.data.ok, true);
    assert.equal(approved.data.role, "captain");

    const status = await runInRequest(() =>
      access.readDeskStatus({ phone: captainPhone, purpose: "captain", deviceKey: CAP_KEY_1 }),
    );
    assert.equal(status.data.state, "approved");

    const confirmed = await runInRequest(() =>
      access.confirmAccessCode({
        phone: captainPhone,
        code: status.data.state === "approved" ? status.data.code : "",
        deviceKey: CAP_KEY_1,
        purpose: "captain",
      }),
    );
    assert.equal(confirmed.data.ok, true);
    assert.equal(confirmed.data.role, "captain");

    const actor = await runInRequest(() => access.openCaptain(captainPhone, CAP_KEY_1));
    assert.equal(actor.data.role, "captain");
    assert.equal(actor.data.phone, captainPhone);

    const resumed = await runInRequest(() =>
      access.bootstrapDeviceAccount({ customerKey: "", captainKey: CAP_KEY_1 }),
    );
    assert.equal(resumed.data.captain?.status, "approved");
    assert.equal(resumed.data.captain?.role, "captain");
    assert.equal(resumed.data.captain?.phone, captainPhone);

    const decisions = await runInRequest(() => access.listDeskDecisions(20), ownerCookieHeader);
    const log = decisions.data.find((d) => d.phone === captainPhone && d.purpose === "captain");
    assert.ok(log);
    assert.equal(log.decision, "approved");
  });

  test("5. رفض طلب التسجيل وحفظ سجل القرار ومنع تفعيل الحساب", async () => {
    const sent = await runInRequest(() =>
      access.sendAccessCode({
        phone: rejectedPhone,
        purpose: "customer",
        name: "علي حسن الساعدي",
        address: "العراق · بغداد",
        deviceKey: CUST_KEY_REJ,
        nationalityType: "iraqi",
      }),
    );
    assert.equal(sent.data.state, "pending");

    const rejected = await runInRequest(
      () => access.rejectDeskCode({ phone: rejectedPhone, purpose: "customer", reason: "البيانات غير مطابقة" }),
      ownerCookieHeader,
    );
    assert.equal(rejected.data.ok, true);

    const sql = await dbMod.getSql();
    const members = await sql<{ phone: string }>`select phone from members where phone = ${rejectedPhone}`;
    assert.equal(members.length, 0, "rejected applicant must not have an active member account");

    const status = await runInRequest(() =>
      access.readDeskStatus({ phone: rejectedPhone, purpose: "customer", deviceKey: CUST_KEY_REJ }),
    );
    assert.equal(status.data.state, "rejected");

    const resumed = await runInRequest(() =>
      access.bootstrapDeviceAccount({ customerKey: CUST_KEY_REJ, captainKey: "" }),
    );
    assert.equal(resumed.data.customer?.status, "rejected");

    await assert.rejects(
      () => access.openCustomer(rejectedPhone, CUST_KEY_REJ),
      /الحساب غير مفعّل/,
    );

    const decisions = await runInRequest(() => access.listDeskDecisions(20), ownerCookieHeader);
    const log = decisions.data.find((d) => d.phone === rejectedPhone && d.decision === "rejected");
    assert.ok(log, "rejection decision must be persisted in desk_decisions");
    assert.equal(log.note, "البيانات غير مطابقة");

    // Verify rejected applicant can cleanly resubmit corrected application (verifies saveDesk SQL UPDATE)
    const resent = await runInRequest(() =>
      access.sendAccessCode({
        phone: rejectedPhone,
        purpose: "customer",
        name: "علي حسن محمد الساعدي",
        address: "العراق · بغداد",
        deviceKey: CUST_KEY_REJ,
        nationalityType: "iraqi",
      }),
    );
    assert.equal(resent.data.state, "pending");
  });

  test("6. محاولة الدخول أو فتح الواجهة قبل اعتماد فريق حرفة", async () => {
    await runInRequest(() =>
      access.sendAccessCode({
        phone: pendingCustomerPhone,
        purpose: "customer",
        name: "سالم نوري الخفاجي",
        address: "العراق · بغداد",
        deviceKey: CUST_KEY_PEND,
        nationalityType: "iraqi",
      }),
    );

    await runInRequest(() =>
      access.sendAccessCode({
        phone: pendingCaptainPhone,
        purpose: "captain",
        name: "جاسم محسن العامري",
        address: "سباكة · العمر 35 · خبرة 8 سنة · يتحمل العمل الشاق · بغداد",
        deviceKey: CAP_KEY_PEND,
        nationalityType: "iraqi",
      }),
    );

    await assert.rejects(() => access.openCustomer(pendingCustomerPhone, CUST_KEY_PEND), /قيد المراجعة/);
    await assert.rejects(() => access.requireActor(CUST_KEY_PEND, pendingCustomerPhone), /قيد المراجعة/);
    await assert.rejects(
      () =>
        access.confirmAccessCode({
          phone: pendingCustomerPhone,
          code: "123456",
          deviceKey: CUST_KEY_PEND,
          purpose: "customer",
        }),
      /قيد المراجعة/,
    );

    await assert.rejects(() => access.openCaptain(pendingCaptainPhone, CAP_KEY_PEND), /قيد المراجعة/);
    await assert.rejects(() => access.requireActor(CAP_KEY_PEND, pendingCaptainPhone), /قيد المراجعة/);

    const resumed = await runInRequest(() =>
      access.bootstrapDeviceAccount({ customerKey: CUST_KEY_PEND, captainKey: CAP_KEY_PEND }),
    );
    assert.equal(resumed.data.customer?.status, "pending");
    assert.equal(resumed.data.captain?.status, "pending");
  });

  test("7. منع تكرار التسجيل بنفس رقم الهاتف للطلبات قيد المراجعة والحسابات المعتمدة", async () => {
    await assert.rejects(
      () =>
        access.sendAccessCode({
          phone: pendingCustomerPhone,
          purpose: "customer",
          name: "سالم نوري الخفاجي",
          address: "العراق · بغداد",
          deviceKey: CUST_KEY_PEND,
          nationalityType: "iraqi",
        }),
      /طلب تسجيل قيد المراجعة لهذا الرقم بالفعل/,
    );

    await assert.rejects(
      () =>
        access.sendAccessCode({
          phone: customerPhone,
          purpose: "customer",
          name: "أحمد كريم الجبوري",
          address: "العراق · بغداد",
          deviceKey: CUST_KEY_1,
          nationalityType: "iraqi",
        }),
      /مسجّل ومعتمد مسبقاً/,
    );

    await assert.rejects(
      () =>
        access.sendAccessCode({
          phone: pendingCaptainPhone,
          purpose: "captain",
          name: "جاسم محسن العامري",
          address: "سباكة · العمر 35 · خبرة 8 سنة · يتحمل العمل الشاق · بغداد",
          deviceKey: CAP_KEY_PEND,
          nationalityType: "iraqi",
        }),
      /طلب تسجيل قيد المراجعة لهذا الرقم بالفعل/,
    );

    await assert.rejects(
      () =>
        access.sendAccessCode({
          phone: captainPhone,
          purpose: "captain",
          name: "حسين علي الربيعي",
          address: "كهرباء منازل · العمر 31 · خبرة 6 سنة · يتحمل العمل الشاق · بغداد",
          deviceKey: CAP_KEY_1,
          nationalityType: "iraqi",
        }),
      /مسجّل ومعتمد مسبقاً/,
    );
  });

  test("8. الفصل التام بين صلاحيات الزبون والكابتن ومنع تبديل الدور دون اعتماد رسمي", async () => {
    // Customer phone cannot register as Captain or access Captain endpoints
    await assert.rejects(
      () =>
        access.sendAccessCode({
          phone: customerPhone,
          purpose: "captain",
          name: "أحمد كريم الجبوري",
          address: "كهرباء منازل · العمر 30 · خبرة 4 سنة · يتحمل العمل الشاق · بغداد",
          deviceKey: CUST_KEY_1,
          nationalityType: "iraqi",
        }),
      /مسجّل بدور آخر/,
    );
    await assert.rejects(() => access.openCaptain(customerPhone, CUST_KEY_1), /للكابتن فقط/);
    await assert.rejects(() => access.requireActor(CUST_KEY_1, customerPhone, "captain"), /للكابتن فقط/);

    const custAsCapResume = await runInRequest(() =>
      access.bootstrapDeviceAccount({ customerKey: "", captainKey: CUST_KEY_1 }),
    );
    assert.equal(custAsCapResume.data.captain, null);

    // Captain phone cannot register as Customer or access Customer endpoints
    await assert.rejects(
      () =>
        access.sendAccessCode({
          phone: captainPhone,
          purpose: "customer",
          name: "حسين علي الربيعي",
          address: "العراق · بغداد",
          deviceKey: CAP_KEY_1,
          nationalityType: "iraqi",
        }),
      /مسجّل بدور آخر/,
    );
    await assert.rejects(() => access.openCustomer(captainPhone, CAP_KEY_1), /مخصص للكابتن فقط/);
    await assert.rejects(() => access.requireActor(CAP_KEY_1, captainPhone, "customer"), /مخصص للكابتن فقط/);

    const capAsCustResume = await runInRequest(() =>
      access.bootstrapDeviceAccount({ customerKey: CAP_KEY_1, captainKey: "" }),
    );
    assert.equal(capAsCustResume.data.customer, null);
  });

