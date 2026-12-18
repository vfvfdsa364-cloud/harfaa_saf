import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { classifyAdminNoticeTone } from "./admin-notice-tone";

test("classifyAdminNoticeTone marks account deficiency notices as red and approvals/regular info as green", () => {
  // 1. Exact screenshot deficiency notice
  assert.equal(
    classifyAdminNoticeTone({
      id: "m-1700000000000-07701234567",
      title: "تعديل الحساب",
      body: "حسابك ناقص وهو قيد المراجعه عذرا يرجى تزويدنا بالوثائق الرسمية لانك سائق تكسي",
    }),
    "deficiency",
  );

  // 2. Renew / deleted account notice
  assert.equal(
    classifyAdminNoticeTone({
      id: "renew-07701234567",
      title: "حدّث معلوماتك",
      body: "حُذفت معلوماتك من حرفة. حدّثها وأعد إرسال الاستمارة إلى فريق حرفة حتى يُفتح التطبيق من جديد.",
    }),
    "deficiency",
  );

  // 3. Rejection / fix / violation / lock notices
  assert.equal(
    classifyAdminNoticeTone({
      id: "join-gap-07701234567",
      title: "إدارة فريق حرفة",
      body: "رُفضت استمارة الكابتن لأنها ناقصة: الحرفة. أكملها وأعد الإرسال.",
    }),
    "deficiency",
  );
  assert.equal(
    classifyAdminNoticeTone({
      id: "papers-no-07701234567",
      title: "إدارة فريق حرفة",
      body: "رفض فريق حرفة الصورة أو المستمسكات. أعد الرفع بصورة أوضح.",
    }),
    "deficiency",
  );
  assert.equal(
    classifyAdminNoticeTone({
      id: "n-1700000000000",
      title: "إدارة فريق حرفة",
      body: "أنت مخالف. راجع سياسة رد الأموال وشروط الاستخدام، والتزم بهما. التكرار يُغلق الحساب.",
    }),
    "deficiency",
  );

  // 4. Positive approvals & normal diagnostic / payment notices stay green
  assert.equal(
    classifyAdminNoticeTone({
      id: "join-captain-07701234567",
      title: "إدارة فريق حرفة",
      body: "تمت الموافقة على انضمامك لعائلة حرفة بنجاح",
    }),
    "ok",
  );
  assert.equal(
    classifyAdminNoticeTone({
      id: "papers-07701234567",
      title: "إدارة فريق حرفة",
      body: "تمت الموافقة على صورتك ومعلوماتك ومستمسكاتك من إدارة فريق حرفة",
    }),
    "ok",
  );
  assert.equal(
    classifyAdminNoticeTone({
      id: "why-07701234567",
      title: "لماذا لا يصل الطلب",
      body: "الجهاز: مربوط بعد موافقة فريق حرفة · الموقع: GPS متوقف · الرادار: يعمل · الإشعارات الذكية: تعمل · التوفر: ظاهر · الرصيد: الرصيد يسمح بالاستلام",
    }),
    "ok",
  );
  assert.equal(
    classifyAdminNoticeTone({
      id: "pay-123",
      title: "تم الدفع",
      body: "وصل 10000 دينار عبر زين كاش إلى محفظتك الرقمية في حرفة.",
    }),
    "ok",
  );

  // 5. Explicit tone overrides heuristic
  assert.equal(
    classifyAdminNoticeTone({ title: "إشعار", body: "رسالة عامة", tone: "deficiency" }),
    "deficiency",
  );
  assert.equal(
    classifyAdminNoticeTone({ title: "إشعار", body: "تنبيه", tone: "ok" }),
    "ok",
  );
});

test("admin notices UI and server enforce emblem, red/green tones, actor-scoped deletion, and keep/leave option", () => {
  const noticesSrc = readFileSync(new URL("./notices.ts", import.meta.url), "utf8");
  assert.match(noticesSrc, /export const deleteNotice = createServerFn/);
  assert.match(noticesSrc, /export const clearNotices = createServerFn/);
  assert.match(noticesSrc, /delete from admin_notices where id = \$\{data\.id\} and phone = \$\{actor\.phone\}/);
  assert.match(noticesSrc, /delete from admin_notices where phone = \$\{actor\.phone\}/);

  const settingsSrc = readFileSync(new URL("../routes/settings.tsx", import.meta.url), "utf8");
  assert.match(settingsSrc, /alt="شعار حرفة"/);
  assert.match(settingsSrc, /isRed \? "bg-\[#9f1d1d\] ring-white\/25" : "bg-\[#123a66\] ring-white\/15"/);
  assert.match(settingsSrc, /removeServerNotice/);
  assert.match(settingsSrc, /clearAllNotices/);
  assert.match(settingsSrc, /يمكنك مسحها أو تركها/);

  const dayNoteSrc = readFileSync(new URL("../components/day-note.tsx", import.meta.url), "utf8");
  assert.match(dayNoteSrc, /alt="شعار حرفة"/);
  assert.match(dayNoteSrc, /bg-\[#9f1d1d\]/);
  assert.match(dayNoteSrc, /إبقاء الرسالة/);
  assert.match(dayNoteSrc, /deleteNotice/);

  const shellSrc = readFileSync(new URL("../components/shell.tsx", import.meta.url), "utf8");
  assert.match(shellSrc, /<AdminPing \/>/);
});
