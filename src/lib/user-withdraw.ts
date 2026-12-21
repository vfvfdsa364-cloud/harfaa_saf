import { createServerFn } from "@tanstack/react-start";
import { isUserPayoutMethod } from "@/lib/user-payout";

export const withdrawOwnBalance = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const row = (input ?? {}) as { phone?: string; amount?: number; method?: string; wallet?: string; clientKey?: string; deviceKey?: string; seenFee?: number };
    const phone = String(row.phone ?? "").replace(/\s/g, "");
    const wallet = String(row.wallet ?? "").replace(/\s/g, "");
    const method = String(row.method ?? "");
    const clientKey = String(row.clientKey ?? "");
    const deviceKey = String(row.deviceKey ?? "");
    if (!/^07\d{9}$/.test(phone) || !/^07\d{9}$/.test(wallet)) throw new Error("رقم المحفظة عراقي من 11 خانة ويبدأ بـ 07.");
    if (!isUserPayoutMethod(method)) throw new Error("اختر زين كاش أو آسيا حوالة أو سوبر كي.");
    if (!/^[A-Za-z0-9]{16,80}$/.test(clientKey)) throw new Error("تعذر تثبيت عملية السحب.");
    if (!/^[A-Za-z0-9_-]{43,128}$/.test(deviceKey)) throw new Error("تعذر تثبيت هذا الجهاز.");
    return { phone, wallet, method, clientKey, deviceKey, amount: Math.round(Number(row.amount) || 0), seenFee: Math.round(Number(row.seenFee) || 0) };
  })
  .handler(async ({ data }) => {
    const { withdrawOwnBalance: run } = await import("./user-payout.server");
    return run(data);
  });

export const quoteOwnWithdraw = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const row = (input ?? {}) as { phone?: string; amount?: number; deviceKey?: string };
    const phone = String(row.phone ?? "").replace(/\s/g, "");
    const deviceKey = String(row.deviceKey ?? "");
    if (!/^07\d{9}$/.test(phone)) throw new Error("سجّل رقماً عراقياً أولاً");
    if (!/^[A-Za-z0-9_-]{43,128}$/.test(deviceKey)) throw new Error("تعذر تثبيت هذا الجهاز.");
    return { phone, deviceKey, amount: Math.round(Number(row.amount) || 0) };
  })
  .handler(async ({ data }) => {
    const { quoteOwnWithdraw: run } = await import("./user-payout.server");
    return run(data);
  });

export const listOwnerPayouts = createServerFn({ method: "POST" })
  .validator(() => ({}))
  .handler(async () => {
    const { listPayoutRequests } = await import("./user-payout.server");
    return listPayoutRequests();
  });

export const decideOwnerPayout = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const row = (input ?? {}) as { id?: string; approve?: boolean };
    const id = String(row.id ?? "").slice(0, 80);
    if (id.length < 4) throw new Error("طلب السحب غير موجود");
    return { id, approve: Boolean(row.approve) };
  })
  .handler(async ({ data }) => {
    const { decidePayoutRequest } = await import("./user-payout.server");
    return decidePayoutRequest(data.id, data.approve);
  });
