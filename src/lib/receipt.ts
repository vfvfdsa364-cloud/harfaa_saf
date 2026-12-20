import { tradeOf } from "@/data/catalog";
import { APP_FEE_NAME, APP_FEE_RATE } from "@/lib/app-admin";
import { iqd } from "@/lib/format";
import { deliveryTrade, passengerTrade } from "@/lib/order-status";
import { PAY_METHODS, type Payment } from "@/lib/store";
import { shopVisit } from "@/lib/visit";

export function methodLabel(id: Payment["method"]) {
  if (id === "trial") return "اتفاق سابق";
  return PAY_METHODS.find((m) => m.id === id)?.label ?? id;
}

export function receiptWhen(ts: number) {
  return new Intl.DateTimeFormat("ar-IQ", {
    dateStyle: "full",
    timeStyle: "short",
  }).format(ts);
}

export function paymentSplit(pay: Payment) {
  const feeRate = pay.feeRate ?? APP_FEE_RATE;
  const fee = pay.fee ?? Math.round((pay.amount * feeRate) / 100);
  const captainNet = pay.captainNet ?? pay.amount - fee;
  return { feeRate, fee, captainNet };
}

function coord(lat?: number | null, lng?: number | null) {
  if (typeof lat !== "number" || typeof lng !== "number" || !Number.isFinite(lat) || !Number.isFinite(lng)) return "—";
  return `${lat.toFixed(5)}، ${lng.toFixed(5)}`;
}

const FOOD = new Set(["butcher", "grill", "bakery", "pastry", "grocery", "fruit", "arwa", "sweets", "cooking"]);

export type ReceiptFace = {
  kind: "ride" | "haul" | "deliver" | "order" | "book" | "machine" | "craft";
  title: string;
  system: string;
  tradeLabel: string;
  party: string;
  partyPhone: string;
  fromLabel: string;
  toLabel: string;
  twoPoints: boolean;
  amountWord: string;
  accent: "ride" | "haul" | "deliver" | "craft";
};

function person(who: "m" | "f" | "mix" | undefined, male: string, female: string) {
  return who === "f" ? female : male;
}

export function receiptFace(pay: Payment): ReceiptFace {
  const trade = tradeOf(pay.tradeName);
  const id = trade?.id ?? "";
  const name = trade?.name || pay.tradeName || "حرفة";
  const group = trade?.group ?? "";
  const unit = trade?.unit || "عمل";
  const craftParty = person(trade?.who, "الحرفي", "الحرفية");

  if (id && passengerTrade(id)) {
    const trip = unit === "رحلة" || unit === "مناسبة" ? unit : "مشوار";
    const title = unit === "مناسبة" ? `وصل مناسبة · ${name}` : unit === "رحلة" ? `وصل رحلة · ${name}` : `وصل مشوار · ${name}`;
    return {
      kind: "ride",
      title,
      system: "كروة حسب المسافة بين الانطلاق والوصول",
      tradeLabel: name,
      party: "السائق",
      partyPhone: "هاتف السائق",
      fromLabel: "نقطة الانطلاق",
      toLabel: "نقطة الوصول",
      twoPoints: true,
      amountWord: `أجرة ${trip}`,
      accent: "ride",
    };
  }

  if (group === "سائقو شاحنات" || group === "مواد بناء ثقيلة" || id === "kia-cargo" || id === "moving" || unit === "نقلة" || unit === "عربة" || unit === "كيس") {
    const counted = unit === "عربة" || unit === "كيس" || unit === "قارورة" || unit === "تنكة";
    return {
      kind: "haul",
      title: `وصل نقلة · ${name}`,
      system: counted ? `حساب بال${unit} من التحميل إلى التفريغ` : "أجرة النقلة من التحميل إلى التفريغ",
      tradeLabel: name,
      party: "السائق",
      partyPhone: "هاتف السائق",
      fromLabel: "نقطة التحميل",
      toLabel: "نقطة التفريغ",
      twoPoints: true,
      amountWord: "أجرة النقلة",
      accent: "haul",
    };
  }

  if (id && deliveryTrade(id)) {
    const amanah = id === "amanah";
    return {
      kind: "deliver",
      title: amanah ? `وصل أمانة · ${name}` : `وصل توصيل · ${name}`,
      system: amanah ? "تسليم يد بيد. لا يُفتح ولا يُترك" : `توصيل حسب ${unit}`,
      tradeLabel: name,
      party: "الموصّل",
      partyPhone: "هاتف الموصّل",
      fromLabel: "نقطة الاستلام",
      toLabel: "نقطة التسليم",
      twoPoints: true,
      amountWord: "أجرة التوصيل",
      accent: "deliver",
    };
  }

  if (FOOD.has(id)) {
    const seller = person(trade?.who, "البائع", "البائعة");
    return {
      kind: "order",
      title: `وصل طلب · ${name}`,
      system: `تجهيز وتسليم · حساب بال${unit}`,
      tradeLabel: name,
      party: seller,
      partyPhone: `هاتف ${seller}`,
      fromLabel: "نقطة التجهيز",
      toLabel: "نقطة التسليم",
      twoPoints: true,
      amountWord: `قيمة ${unit}`,
      accent: "deliver",
    };
  }

  if (id && shopVisit(id, pay.meet)) {
    return {
      kind: "book",
      title: `وصل حجز في المحل · ${name}`,
      system: "الزبون يأتي إلى المحل",
      tradeLabel: name,
      party: craftParty,
      partyPhone: `هاتف ${craftParty}`,
      fromLabel: "موقع المحل",
      toLabel: "موقع آخر",
      twoPoints: false,
      amountWord: "أجرة الحجز",
      accent: "craft",
    };
  }

  if (id && trade && shopVisit(id, "shop") && pay.meet === "captain") {
    return {
      kind: "book",
      title: `وصل زيارة للبيت · ${name}`,
      system: "الحرفي يأتي إلى بيت الزبون",
      tradeLabel: name,
      party: craftParty,
      partyPhone: `هاتف ${craftParty}`,
      fromLabel: "موقع الزبون",
      toLabel: "موقع آخر",
      twoPoints: false,
      amountWord: "أجرة الزيارة",
      accent: "craft",
    };
  }

  if (group === "معدات ثقيلة") {
    return {
      kind: "machine",
      title: `وصل تشغيل · ${name}`,
      system: `تشغيل في الموقع · حساب بال${unit}`,
      tradeLabel: name,
      party: "السائق",
      partyPhone: "هاتف السائق",
      fromLabel: "موقع التشغيل",
      toLabel: "موقع آخر",
      twoPoints: false,
      amountWord: `أجرة ${unit}`,
      accent: "haul",
    };
  }

  return {
    kind: "craft",
    title: `وصل عمل · ${name}`,
    system: `عمل في الموقع · حساب بال${unit}`,
    tradeLabel: name,
    party: craftParty,
    partyPhone: `هاتف ${craftParty}`,
    fromLabel: "موقع العمل",
    toLabel: "موقع آخر",
    twoPoints: false,
    amountWord: `أجرة ${unit}`,
    accent: "craft",
  };
}

export function receiptRows(pay: Payment) {
  const face = receiptFace(pay);
  const split = paymentSplit(pay);
  const rows: [string, string][] = [
    ["رقم الوصل", pay.id],
    ["التاريخ", receiptWhen(pay.createdAt)],
    ["نظام الوصل", face.system],
    ["الزبون", pay.customerName.trim() || "—"],
    ["الرمز التعريفي", pay.customerCode?.trim() || "—"],
    [face.fromLabel, coord(pay.pickupLat, pay.pickupLng)],
  ];
  const drop = coord(pay.destLat, pay.destLng);
  if (face.twoPoints || drop !== "—") rows.push([face.toLabel, drop]);
  rows.push(
    [face.party, pay.makerName],
    [face.partyPhone, pay.makerPhone],
    ["الحرفة", face.tradeLabel],
    ["المكان", `${pay.area}، ${pay.cityName}`],
    ["طريقة الدفع", methodLabel(pay.method)],
    ["مرجع الدفع", pay.reference],
    ["البيان", pay.note || face.amountWord],
    ["الحالة", "مدفوع"],
    ["المبلغ", iqd(pay.amount)],
    [APP_FEE_NAME, `تم استقطاع عمولة التطبيق · ${iqd(split.fee)}`],
    [`صافي ${face.party}`, iqd(split.captainNet)],
  );
  return rows;
}

const ACCENT = {
  ride: "#123a66",
  haul: "#10233d",
  deliver: "#a33b12",
  craft: "#146c36",
};

export function receiptHtml(pay: Payment) {
  const face = receiptFace(pay);
  const rows = receiptRows(pay)
    .map(
      ([label, value]) =>
        `<tr><th>${escapeHtml(label)}</th><td>${escapeHtml(value)}</td></tr>`,
    )
    .join("");
  return `<!doctype html>
<html lang="ar" dir="rtl">
<meta charset="utf-8">
<title>${escapeHtml(face.title)} ${escapeHtml(pay.id)}</title>
<style>
  @page { size: A4; margin: 16mm; }
  body { font-family: "IBM Plex Sans Arabic", Tahoma, sans-serif; color: #111; margin: 0; }
  .bar { height: 8px; background: ${ACCENT[face.accent]}; margin-bottom: 8mm; }
  h1 { font-size: 20pt; margin: 0; }
  p { margin: 4px 0 12px; color: #333; }
  table { width: 100%; border-collapse: collapse; border-top: 1px solid #111; }
  th, td { border-bottom: 1px solid #ccc; text-align: right; padding: 8px 0; }
  th { width: 34%; color: #333; font-weight: 600; }
  .sum { margin-top: 8mm; padding-top: 4mm; border-top: 2px solid #111; font-size: 22pt; font-weight: 700; color: #111; }
</style>
<div class="bar"></div>
<h1>${escapeHtml(face.title)}</h1>
<p>${escapeHtml(face.system)}</p>
<table>${rows}</table>
<p class="sum">${escapeHtml(iqd(pay.amount))}</p>
</html>`;
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "\u0026amp;")
    .replaceAll("<", "\u0026lt;")
    .replaceAll(">", "\u0026gt;")
    .replaceAll("\"", "\u0026quot;");
}

export function downloadReceipt(pay: Payment) {
  const blob = new Blob([receiptHtml(pay)], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${pay.id}.html`;
  a.click();
  URL.revokeObjectURL(url);
}
