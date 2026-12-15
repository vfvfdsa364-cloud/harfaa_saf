import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { LegalPage } from "@/components/legal-page";
import { resumeAccess } from "@/lib/access";
import { askAccountRemoval, requestWebDeleteCode, submitWebDelete } from "@/lib/account";
import { captainDeviceKey, deviceKey } from "@/lib/device-key";
import { isIraqiPhone, rememberedCaptainPhone, toIraqiPhone } from "@/lib/phone";
import { useApp } from "@/lib/store";

export const Route = createFileRoute("/privacy")({
  component: PrivacyPage,
  head: () => ({
    meta: [
      { title: "سياسة الخصوصية · حرفة" },
      { name: "description", content: "سياسة خصوصية تطبيق حرفة: كيف يُستخدم الاسم والهاتف والموقع والصور والصوت." },
    ],
  }),
});

function PrivacyPage() {
  const phone = useApp((s) => s.phone);
  const customerName = useApp((s) => s.customerName);
  const captain = useApp((s) => s.captain);
  const role = useApp((s) => s.role);
  const [confirm, setConfirm] = useState(false);
  const [reason, setReason] = useState("");
  const [scope, setScope] = useState("account");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [webPhone, setWebPhone] = useState("");
  const [webCode, setWebCode] = useState("");
  const [webSent, setWebSent] = useState(false);
  const [courtTaps, setCourtTaps] = useState(0);
  const accountPhone = (role === "captain" ? captain?.phone : phone) || phone;
  const accountName = ((role === "captain" ? captain?.name : customerName) || customerName).trim();
  const registered = isIraqiPhone(accountPhone);

  useEffect(() => {
    if (window.location.hash !== "#delete-account") return;
    setConfirm(true);
    document.getElementById("delete-account")?.scrollIntoView({ block: "start" });
  }, []);

  async function resolveKey(clean: string) {
    return role === "captain" ? captainDeviceKey(clean).catch(() => deviceKey("captain")) : deviceKey("customer");
  }

  async function eraseNow() {
    const why = reason.replace(/\s+/g, " ").trim();
    if (why.length < 3) {
      setNote("اكتب سبب الحذف.");
      return;
    }
    const customerPhone = toIraqiPhone(phone);
    const captainPhone = toIraqiPhone(captain?.phone || rememberedCaptainPhone());
    const tries: { phone: string; key: string }[] = [];
    const current = toIraqiPhone(accountPhone);
    if (current) tries.push({ phone: current, key: await resolveKey(current) });
    if (customerPhone && customerPhone !== current) tries.push({ phone: customerPhone, key: await deviceKey("customer") });
    if (captainPhone && captainPhone !== current) tries.push({ phone: captainPhone, key: await captainDeviceKey(captainPhone).catch(() => deviceKey("captain")) });
    if (!tries.length) {
      tries.push({ phone: "", key: await deviceKey("customer") });
      tries.push({ phone: "", key: await deviceKey("captain") });
    }
    setBusy(true);
    let last = "الحذف لمن سجّل رقماً عراقياً، زبون أو كابتن.";
    try {
      for (const attempt of tries) {
        try {
          if (attempt.phone) await resumeAccess({ data: { phone: attempt.phone, deviceKey: attempt.key } }).catch(() => undefined);
          const result = await askAccountRemoval({ data: { phone: attempt.phone, deviceKey: attempt.key, reason: why, scope } });
          setConfirm(false);
          setReason("");
          setNote(result.pending ? "طلبك موجود عند فريق حرفة." : "وصل الطلب فوراً. المعالجة خلال 7 أيام بعد التدقيق.");
          return;
        } catch (error) {
          last = error instanceof Error ? error.message : last;
        }
      }
      setNote(last);
    } finally {
      setBusy(false);
    }
  }

  async function sendWebCode() {
    setBusy(true);
    setNote("");
    try {
      await requestWebDeleteCode({ data: { phone: webPhone.replace(/\s/g, "") } });
      setWebSent(true);
      setNote("أُرسل رمز التحقق إلى الرقم. صلاحيته خمس دقائق.");
    } catch (error) {
      setNote(error instanceof Error ? error.message : "تعذر إرسال الرمز.");
    } finally {
      setBusy(false);
    }
  }

  async function sendWebRequest() {
    setBusy(true);
    setNote("");
    try {
      const result = await submitWebDelete({
        data: { phone: webPhone.replace(/\s/g, ""), code: webCode.replace(/\s/g, ""), reason, scope },
      });
      setWebCode("");
      setReason("");
      setNote(result.pending ? "طلبك موجود عند فريق حرفة." : "وصل الطلب من الويب. المعالجة خلال 7 أيام بعد التدقيق.");
    } catch (error) {
      setNote(error instanceof Error ? error.message : "تعذر إرسال الطلب.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <LegalPage title="سياسة الخصوصية" english="سياسة الخصوصية" mark="حرفة" updated="آخر تحديث: 12 كانون الأول 2026">
      <p>
        تطبيق حرفة على harfaa.com وسيط يربط الزبون بالحرفي داخل العراق. هذه السياسة هي المرجع لما نجمعه، ولماذا، ومع من يُشارك، وكيف يُحذف. لا نبيع البيانات، ولا نعرض إعلانات، والتطبيق ليس لمن هم دون 18 سنة.
      </p>
      <p>
        الجهة المسؤولة: تطبيق حرفة. للتواصل في الخصوصية والحذف: security@harfaa.com. العنوان على الويب: https://harfaa.com/privacy
      </p>

      <h2 className="pt-2 text-lg font-bold">ما نجمعه</h2>
      <ul className="list-disc space-y-1 pe-5">
        <li>الاسم ورقم الهاتف العراقي: لإنشاء الحساب وتمكين الطرفين من التواصل بعد الطلب.</li>
        <li>المحافظة والمنطقة ووصف العمل والوقت: لإيصال الطلب إلى حرفي مناسب.</li>
        <li>الموقع، تقريباً أو بدقة، بعد شرح داخل التطبيق ثم إذنك: لمطابقة القريب وعرض المسافة أثناء الطلب والطريق. لا نتتبع الموقع في الخلفية، ولا نربطه بإعلان.</li>
        <li>المحادثة النصية، والصوت إذا فعّلت الميكروفون: لتنسيق العمل بينكما.</li>
        <li>صورة الحرفي، ومستمسك المركبة، ورقم اللوحة، ورقم الشاصي، إن أرسلها الحرفي: تبقى في ملف الإدارة ولا تُعرض للزبون.</li>
        <li>التقييم ورصيد المحفظة داخل التطبيق، إن استُخدم.</li>
        <li>رمز إشعار الجهاز، إذا سمحت بالإشعارات: لإيقاظ الهاتف عند طلب أو تحديث، من غير فحص مستمر.</li>
        <li>إعدادات هذا الهاتف، مثل اللغة والصوت، تبقى على جهازك.</li>
      </ul>
      <p>لا نطلب دفتر العناوين، ولا رسائل الجوال، ولا رقم البطاقة المصرفية. عمولة التطبيق تُحسب من محفظة الكابتن، ولا يُحفظ رقم البطاقة على الهاتف.</p>

      <h2 className="pt-2 text-lg font-bold">لماذا نستخدمها</h2>
      <p>
        لفتح الحساب، وإيصال الطلب، وإظهار الاتفاق والمسار، وحفظ ملف الحرفي لدى الإدارة، وإرسال إشعار عند الحاجة، ومنع الإساءة. الأساس هو تنفيذ الخدمة التي طلبتها وحماية المستخدمين. لا نستخدم البيانات لملف إعلاني ولا نبيعها.
      </p>

      <h2 className="pt-2 text-lg font-bold">مع من تُشارك</h2>
      <ul className="list-disc space-y-1 pe-5">
        <li>الحرفي الذي يقبل طلبك يرى اسمك ورقمك ووصف العمل والموقع اللازم للوصول.</li>
        <li>بعد الاتفاق ترى بيانات الحرفي اللازمة لإتمام العمل.</li>
        <li>خادم التطبيق يحفظ السجل. خريطة الشوارع تُطلب بلا اسم ولا رقم هاتف.</li>
        <li>واتساب وويز لا يُفتحان إلا إذا ضغطت الزر بنفسك.</li>
        <li>نظام إشعارات الهاتف يستلم عنوان الإشعار فقط إذا وافقت.</li>
      </ul>
      <p
        onClick={() => setCourtTaps((n) => n + 1)}
        className={courtTaps >= 3 ? undefined : "h-3 select-none overflow-hidden text-transparent"}
        aria-hidden={courtTaps < 3}
      >
        تحتفظ حرفة بالرمز التعريفي الخاص بالمستخدمين وببياناتهم الموثّقة، ولا تسلّمها للسلطات العراقية المختصة إلا بأمر قضائي.
      </p>
      <p>لا نبيع البيانات لطرف إعلاني. إذا وُجد دفع لاحقاً عبر بوابة دفع، فالبوابة تعالج المبلغ ونحتفظ بمرجع العملية لا برقم البطاقة.</p>

      <h2 className="pt-2 text-lg font-bold">المدة والحذف</h2>
      <p>
        يُستقبل طلب الحذف فور إرساله من هذه الصفحة أو من الإعدادات أو من الرابط العام https://www.harfaa.com/privacy#delete-account. المعالجة المعلنة سبعة أيام بعد تدقيق الفريق، بلا مدة افتراضية من 90 يوماً. حذف التطبيق من الهاتف ليس طلباً للحذف.
      </p>
      <p>
        عند الموافقة يُحذف الملف الشخصي والجلسات والأجهزة الموثوقة والصور والملفات والموقع والمحادثات. تبقى السجلات المالية خمس سنوات، وسجلات النزاع والطلبات المغلقة ثلاث سنوات بعد إغلاقها، ورقم الحظر إن وُجد. هذه السجلات منفصلة عن الملف ولا تُعرض في التطبيق بعد الحذف. نسخ Neon الاحتياطية تتقادم خلال سبعة أيام ولا تُستخدم لإعادة حساب محذوف.
      </p>
      <p>
        إذا كان هناك طلب عمل جارٍ يُؤجَّل الحذف حتى يُغلق، حتى لا تضيع حقوق الزبون أو الكابتن. يمكنك طلب حذف المحادثات أو الموقع أو الصور أو بيانات الملف دون إغلاق الحساب.
      </p>

      <h2 className="pt-2 text-lg font-bold">المصادقة الثنائية</h2>
      <p>
        فتح الجلسة الحساسة، ومنها المحفظة وحذف الحساب، لا يتم برقم الهاتف وحده. هناك عاملان، وكلاهما لازم:
      </p>
      <ul className="list-disc space-y-1 pe-5">
        <li>العامل الأول: رقم عراقي مسجّل في الحساب، بصيغة 07، وهو ما يعرّف صاحب الحساب.</li>
        <li>العامل الثاني: مفتاح يصنعه هذا الهاتف ويبقى عليه. السيرفر لا يحفظ المفتاح، بل بصمته فقط. جهاز آخر، حتى لو كتب الرقم نفسه، لا يحصل على جلسة.</li>
      </ul>
      <p>
        بعد تطابق العاملين يُصدر السيرفر جلسة لمدة اثنتي عشرة ساعة في كعكة لا يقرأها جافاسكربت الصفحة. الجلسات القديمة التي فُتحت بالرقم وحده لم تعد تُقبل. هذه ليست رسالة نصية، ولا رمز تطبيق مصادقة، ولا كلمة سر يكتبها المستخدم. مسح بيانات التطبيق من الهاتف يزيل المفتاح، ولا يستطيع جهاز جديد فتح الجلسة بمفرده. للاستعادة راسل security@harfaa.com من رقم الحساب.
      </p>

      <h2 className="pt-2 text-lg font-bold">الحماية والأطفال</h2>
      <p>
        الاتصال بالموقع مشفّر. لوحة الإدارة ليست جزءاً من حساب الزبون أو الحرفي. التطبيق غير موجّه لمن هم دون 18 سنة، ولا نجمع بياناتهم عن قصد. إذا وصلنا حساب لطفل نحذفه عند العلم.
      </p>

      <h2 className="pt-2 text-lg font-bold">حقوقك</h2>
      <p>
        يمكنك الاطلاع على ما يظهر في حسابك داخل التطبيق، وتصحيح الاسم والمهنة من الإعدادات، وحذف الحساب من النموذج أدناه، ورفض الموقع أو الإشعار مع بقاء التطبيق قابلاً للاستخدام في حدود ما لا يحتاج إلى ذلك الإذن.
      </p>

      <h2 className="pt-2 text-lg font-bold">القانون الواجب</h2>
      <p>
        التطبيق خاضع للقوانين بهذا الترتيب، ولا يقدّم الأدنى على الأعلى: أولاً قوانين جمهورية العراق، ومنها القانون المدني وقانون حماية المستهلك وأحكام التعامل الإلكتروني. ثانياً القوانين والاتفاقات العربية ذات الصلة إذا لم تخالف القانون العراقي. ثالثاً القواعد الدولية، ومنها حماية البيانات الأوروبية، إذا انطبقت على المستخدم ولم تُسقط حقاً يوجبه القانون العراقي.
      </p>
      <h2 className="pt-2 text-lg font-bold">حقوق المستخدم وفق حماية البيانات الأوروبية</h2>
      <p>
        حقوق حماية البيانات الأوروبية تأتي في المرتبة الثالثة. تُمارَس إذا كنت داخل الاتحاد الأوروبي أو المنطقة الاقتصادية الأوروبية وشملك ذلك النظام، ومن غير أن تتقدم على القانون العراقي:
      </p>
      <ul className="list-disc space-y-1 pe-5">
        <li>العلم: هذه الصفحة تخبرك بما نجمعه ولماذا ومع من يُشارك.</li>
        <li>الاطلاع: افتح حسابك وطلباتك ورسائلك داخل التطبيق، أو اطلب نسخة على security@harfaa.com.</li>
        <li>التصحيح: عدّل اسمك ومهنتك وبياناتك من الإعدادات، أو اطلب التصحيح بالبريد.</li>
        <li>الحذف: احذف الحساب من هذه الصفحة على نفس الهاتف. نرد على طلب البريد خلال 30 يوماً.</li>
        <li>تقييد المعالجة أو الاعتراض: أوقف الموقع والإشعارات والميكروفون من إعدادات الهاتف، أو اطلب إيقاف استخدام غير لازم للخدمة.</li>
        <li>نقل البيانات: اطلب ملخصاً مقروءاً لبيانات حسابك بالبريد، ونرسل ما يرتبط برقمك.</li>
        <li>سحب الموافقة: الموقع والإشعار والصوت اختياريان. سحب الإذن لا يمس شرعية ما تم قبل السحب.</li>
        <li>قرار آلي: مطابقة الحرفي بالمسافة والمهنة مساعدة فقط. قبول الطلب ورفضه قرار إنساني، وليس قراراً آلياً يُنتج أثراً قانونياً وحدك.</li>
        <li>الشكوى: يمكنك مراجعة سلطة حماية البيانات في بلد إقامتك الأوروبي. للتطبيق راسل security@harfaa.com أولاً.</li>
      </ul>
      <p>لا ننقل بياناتك لبيعها، ولا نستخدمها لإعلان. ما يبقى بعد الحذف مذكور في فقرة المدة: رقم محظور بلا ملف شخصي، وسجل طلب الحذف نفسه.</p>

      <h2 className="pt-2 text-lg font-bold">ملخص السياسة</h2>
      <div className="space-y-3">
        <p>حرفة تجمع الزبون بحرفي مستقل في العراق. لا نبيع البيانات الشخصية ولا نعرض إعلانات. التطبيق غير موجّه لمن دون ١٨ سنة.</p>
        <p>نجمع الاسم ورقم الهاتف العراقي والمحافظة والمنطقة ووصف العمل، والموقع بعد شرح داخل التطبيق وموافقتك، ولأجل الطلب والمسار فقط. لا نتتبع الموقع في الخلفية. المحادثة والصوت الاختياري وصور الكابتن وأوراق المركبة تُحفظ لأجل العمل. أوراق المركبة تبقى عند المشغّل ولا تُعرض للزبون. رمز الإشعار يُحفظ فقط إذا سمحت بالإشعارات.</p>
        <p>يرى الطرف الآخر ما يلزم لإنجاز العمل. طلب خرائط البلاط يتم من غير اسمك أو رقمك. واتساب وويز يفتحان فقط إذا ضغطت عليهما. لا نخزن أرقام البطاقات.</p>
        <p>القانون العراقي أولاً، ثم القوانين العربية المنطبقة، ثم القواعد الدولية مثل حماية البيانات الأوروبية حيث تنطبق ومن غير أن تُسقط القانون العراقي. يمكنك حذف الحساب من هذه الصفحة ومن الهاتف نفسه. يُحذف الملف والطلبات والرسائل والصور والأوراق واشتراك الإشعار المرتبط بالرقم. قد يبقى حظر إساءة برقم الهاتف فقط. راسل security@harfaa.com. هذه الصفحة هي سياسة الخصوصية العلنية: https://harfaa.com/privacy</p>
      </div>

      <h2 id="delete-account" className="scroll-mt-24 pt-2 text-lg font-bold">حذف الحساب والبيانات</h2>
      <p>الرابط العام، من داخل التطبيق أو من المتصفح دون تثبيت التطبيق: https://www.harfaa.com/privacy#delete-account. التحقق من صاحب الرقم لازم قبل تنفيذ الحذف.</p>
      {registered && accountName ? <p className="text-center font-semibold">{accountName}</p> : null}
      <select value={scope} onChange={(event) => setScope(event.target.value)} className="h-11 rounded-xl bg-white px-3 text-sm font-bold text-[#10233d] ring-1 ring-line">
        <option value="account">حذف الحساب نهائياً</option>
        <option value="messages">حذف المحادثات فقط</option>
        <option value="location">حذف الموقع فقط</option>
        <option value="files">حذف الصور والملفات فقط</option>
        <option value="profile">حذف بيانات الملف دون إغلاق الحساب</option>
      </select>
      {confirm ? (
        <div className="grid gap-2">
          <textarea value={reason} onChange={(event) => setReason(event.target.value.slice(0, 180))} placeholder="سبب الحذف" className="min-h-20 rounded-xl bg-white px-3 py-2 text-sm text-[#10233d] ring-1 ring-line" />
          <button type="button" disabled={busy} onClick={() => void eraseNow()} className="h-12 rounded-xl bg-[#9f1d1d] px-4 font-bold text-white disabled:opacity-50">
            {busy ? "جارٍ الإرسال…" : "إرسال الطلب من هذا الهاتف"}
          </button>
          {!busy ? <button type="button" onClick={() => setConfirm(false)} className="h-11 text-sm font-bold text-stone">تراجع</button> : null}
        </div>
      ) : (
        <button type="button" onClick={() => { setConfirm(true); setNote(""); }} className="h-12 rounded-xl bg-[#9f1d1d] px-4 font-bold text-white">
          طلب الحذف من هذا الهاتف
        </button>
      )}
      <div className="grid gap-2 rounded-2xl bg-white/70 p-3 ring-1 ring-line">
        <p className="text-sm font-bold">من خارج التطبيق</p>
        <p className="text-sm">اكتب الرقم العراقي المسجّل. يصلك رمز تحقق، ثم يُفتح الطلب للفريق. لا يُحذف شيء قبل التحقق والتدقيق.</p>
        <input value={webPhone} onChange={(event) => setWebPhone(event.target.value.replace(/[^\d]/g, "").slice(0, 11))} placeholder="07xxxxxxxxx" dir="ltr" inputMode="numeric" className="h-11 rounded-xl bg-white px-3 text-sm ring-1 ring-line" />
        <button type="button" disabled={busy} onClick={() => void sendWebCode()} className="h-11 rounded-xl bg-[#10233d] text-sm font-bold text-white disabled:opacity-50">إرسال رمز التحقق</button>
        {webSent ? (
          <>
            <input value={webCode} onChange={(event) => setWebCode(event.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="رمز التحقق" dir="ltr" inputMode="numeric" className="h-11 rounded-xl bg-white px-3 text-sm ring-1 ring-line" />
            <textarea value={reason} onChange={(event) => setReason(event.target.value.slice(0, 180))} placeholder="سبب الحذف" className="min-h-20 rounded-xl bg-white px-3 py-2 text-sm text-[#10233d] ring-1 ring-line" />
            <button type="button" disabled={busy} onClick={() => void sendWebRequest()} className="h-12 rounded-xl bg-[#9f1d1d] font-bold text-white disabled:opacity-50">إرسال طلب الحذف</button>
          </>
        ) : null}
      </div>
      {note && <p className="font-semibold">{note}</p>}
    </LegalPage>
  );
}
