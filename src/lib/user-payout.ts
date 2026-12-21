export const USER_PAYOUT_METHODS = ["zain", "asia", "qi"] as const;
export type UserPayoutMethod = (typeof USER_PAYOUT_METHODS)[number];
export const MIN_USER_WITHDRAW = 1000;
/** خصم سحب الشحن غير المستخدم. أجر الشغل لا يُخصم مرة ثانية. */
export const IDLE_WITHDRAW_FEE_RATE = 2;

export const USER_PAYOUT_LABEL: Record<UserPayoutMethod, string> = {
  zain: "زين كاش",
  asia: "آسيا حوالة",
  qi: "سوبر كي",
};

export function isUserPayoutMethod(value: string): value is UserPayoutMethod {
  return value === "zain" || value === "asia" || value === "qi";
}

export function spendableBalance(balance: number, pending = 0) {
  const held = Math.max(0, Math.round(Number(balance) || 0));
  const locked = Math.max(0, Math.round(Number(pending) || 0));
  return Math.max(0, held - locked);
}

export function userWithdrawDecision(spendable: number, amount: number) {
  const value = Math.round(Number(amount) || 0);
  if (!Number.isFinite(value) || value <= 0) return { ok: false as const, reason: "zero" as const, amount: value };
  if (value < MIN_USER_WITHDRAW) return { ok: false as const, reason: "min" as const, amount: value };
  if (value > Math.max(0, Math.round(spendable) || 0)) return { ok: false as const, reason: "over" as const, amount: value };
  return { ok: true as const, reason: "" as const, amount: value };
}

export function quoteWithdraw(input: { earned: number; idle: number; amount: number }) {
  const earned = Math.max(0, Math.round(Number(input.earned) || 0));
  const idle = Math.max(0, Math.round(Number(input.idle) || 0));
  const decision = userWithdrawDecision(earned + idle, input.amount);
  if (!decision.ok) {
    return { ok: false as const, reason: decision.reason, amount: decision.amount, earnedPart: 0, idlePart: 0, fee: 0, payout: 0, rate: 0 };
  }
  const earnedPart = Math.min(decision.amount, earned);
  const idlePart = decision.amount - earnedPart;
  const fee = Math.round((idlePart * IDLE_WITHDRAW_FEE_RATE) / 100);
  const payout = decision.amount - fee;
  return {
    ok: true as const,
    reason: "" as const,
    amount: decision.amount,
    earnedPart,
    idlePart,
    fee,
    payout,
    rate: idlePart > 0 ? IDLE_WITHDRAW_FEE_RATE : 0,
  };
}

export function userWithdrawNote(method: UserPayoutMethod, fee = 0, payout = 0) {
  const base = `سحب إلى ${USER_PAYOUT_LABEL[method]}`;
  if (fee <= 0) return base;
  return `${base}. خصم ${fee} دينار على الشحن غير المستخدم. يصلك ${payout} دينار`;
}

