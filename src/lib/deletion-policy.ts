export const DELETE_SCOPES = ["account", "messages", "location", "files", "profile"] as const;
export type DeleteScope = (typeof DELETE_SCOPES)[number];

export const PROCESSING_DAYS = 7;
export const FINANCE_YEARS = 5;
export const DISPUTE_YEARS = 3;
export const BACKUP_DAYS = 7;

const CLOSED = new Set(["done", "cancelled"]);

export function isDeleteScope(value: string): value is DeleteScope {
  return (DELETE_SCOPES as readonly string[]).includes(value);
}

export function scopeLabel(scope: string) {
  if (scope === "messages") return "حذف المحادثات فقط";
  if (scope === "location") return "حذف الموقع فقط";
  if (scope === "files") return "حذف الصور والملفات فقط";
  if (scope === "profile") return "حذف بيانات الملف دون إغلاق الحساب";
  return "حذف الحساب نهائياً";
}

export function retainedNote(scope: string) {
  if (scope !== "account") return "يبقى الحساب ورقم الهاتف والسجلات المالية. يُحذف النوع المطلوب فقط.";
  return `يُحذف الملف الشخصي والجلسات والأجهزة والصور والمحادثات والموقع. تبقى السجلات المالية ${FINANCE_YEARS} سنوات، وسجلات النزاع والطلبات المغلقة ${DISPUTE_YEARS} سنوات بعد إغلاقها، ورقم الحظر إن وُجد. تُفصل عن الملف. نسخ Neon تتقادم خلال ${BACKUP_DAYS} أيام ولا تُستخدم لإعادة حساب محذوف.`;
}

export function jobIsOpen(status: string) {
  return !CLOSED.has(String(status || ""));
}

export function holdBecauseOpenJob() {
  return "يوجد طلب جارٍ. لا يُحذف الحساب ولا بياناته حتى يُغلق، حتى لا تضيع حقوق الزبون أو الكابتن.";
}
