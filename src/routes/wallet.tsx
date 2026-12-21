import { createFileRoute } from "@tanstack/react-router";
import { ArrowDownLeft, ArrowUpRight, Wallet, X, CheckCircle2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Shell } from "@/components/shell";
import { myCustomerCards, readCustomerWallet, redeemCustomerCard } from "@/lib/customer-wallet";
import { deviceKey } from "@/lib/device-key";
import { CUSTOMER_TOPUP_AMOUNTS } from "@/lib/finance-ledger";
import { iqd } from "@/lib/format";
import { isIraqiPhone } from "@/lib/phone";
import { useApp } from "@/lib/store";
import { startCustomerWalletTopup } from "@/lib/zaincash";
import { USER_PAYOUT_LABEL, type UserPayoutMethod } from "@/lib/user-payout";
import { quoteOwnWithdraw, withdrawOwnBalance } from "@/lib/user-withdraw";
import { cn } from "@/lib/cn";
import { EarningsAnalytics } from "@/components/earnings-analytics";

export const Route = createFileRoute("/wallet")({
  component: CustomerWalletPage,
});

type WalletState = Awaited<ReturnType<typeof readCustomerWallet>>;

function formatDay(stamp: number) {
  return new Date(stamp).toLocaleString("ar-IQ", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function CustomerWalletPage() {
  const phone = useApp((s) => s.phone);
  const role = useApp((s) => s.role);
  const captain = useApp((s) => s.captain);
  const cleanPhone = phone.replace(/\s/g, "");
  const registered = isIraqiPhone(cleanPhone);
  const isCaptainOrProvider = role === "captain" || Boolean(captain?.phone);

  const [wallet, setWallet] = useState<WalletState | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [topupOpen, setTopupOpen] = useState(false);
  const [withdrawOpen, setWithdrawOpen] = useState(false);

  const [pack, setPack] = useState<number>(15000);
  const [customAmount, setCustomAmount] = useState("");
  const [gatewayBusy, setGatewayBusy] = useState(false);

  const [rail, setRail] = useState<UserPayoutMethod>("zain");
  const [payoutWallet, setPayoutWallet] = useState("");
  const [payoutAmount, setPayoutAmount] = useState("");
  const [payoutBusy, setPayoutBusy] = useState(false);
  const [withdrawQuote, setWithdrawQuote] = useState<{ ok: boolean; fee: number; payout: number; earnedPart: number; idlePart: number; rate: number } | null>(null);
  const payoutKey = useRef("");
  const [cardOpen, setCardOpen] = useState(false);
  const [cardCode, setCardCode] = useState("");
  const [cardBusy, setCardBusy] = useState(false);
  const [myCards, setMyCards] = useState<Array<{ id: string; amount: number; status: string; code: string; reference: string }>>([]);

  const loadWallet = useCallback(async () => {
    if (!registered) return;
    setLoading(true);
    setError("");
    try {
      const data = await readCustomerWallet({
        data: { phone: cleanPhone, deviceKey: deviceKey("customer") },
      });
      setWallet(data);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "تعذر قراءة محفظتك الرقمية.");
    } finally {
      setLoading(false);
    }
  }, [cleanPhone, registered]);

  useEffect(() => {
    void loadWallet();
  }, [loadWallet]);

  useEffect(() => {
    const amount = Math.round(Number(payoutAmount) || 0);
    if (!registered || !withdrawOpen || amount <= 0) {
      setWithdrawQuote(null);
      return;
    }
    let alive = true;
    void quoteOwnWithdraw({ data: { phone: cleanPhone, amount, deviceKey: deviceKey("customer") } })
      .then((row) => {
        if (alive) setWithdrawQuote(row);
      })
      .catch(() => {
        if (alive) setWithdrawQuote(null);
      });
    return () => {
      alive = false;
    };
  }, [cleanPhone, payoutAmount, registered, withdrawOpen]);

  const selectedAmount = Math.max(1000, Number(customAmount.replace(/\D/g, "")) || pack);

  async function handleGatewayTopUp() {
    if (gatewayBusy || !registered) return;
    setGatewayBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await startCustomerWalletTopup({
        data: { amount: selectedAmount, deviceKey: deviceKey("customer"), phone: cleanPhone },
      });
      if (result.redirectUrl) {
        const target = result.redirectUrl;
        if (window.top && window.top !== window.self) window.top.location.href = target;
        else window.location.href = target;
        return;
      }
      setNotice(result.message);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "تعذر فتح بوابة زين كاش.");
    } finally {
      setGatewayBusy(false);
    }
  }

  async function handleWithdraw() {
    if (payoutBusy || !registered) return;
    const amt = Math.round(Number(payoutAmount) || 0);
    const pendingHold = wallet?.pending ?? 0;
    const spendable = Math.max(0, (wallet?.balance ?? 0) - pendingHold);
    if (amt <= 0) {
      setError("أدخل مبلغ السحب المطلوب.");
      return;
    }
    if (amt > spendable) {
      setError("المبلغ المطلوب يجاوز الرصيد القابل للسحب. المحجوز بانتظار الموافقة لا يُسحب مرة ثانية.");
      return;
    }
    if (!payoutWallet.trim()) {
      setError("أدخل رقم محفظة الاستلام.");
      return;
    }
    if (!withdrawQuote?.ok) {
      setError("انتظر ظهور الخصم قبل التأكيد.");
      return;
    }
    if (!payoutKey.current) payoutKey.current = crypto.randomUUID().replace(/-/g, "");
    setPayoutBusy(true);
    setError("");
    setNotice("");
    try {
      const row = await withdrawOwnBalance({
        data: {
          phone: cleanPhone,
          amount: amt,
          method: rail,
          wallet: payoutWallet.trim(),
          clientKey: payoutKey.current,
          deviceKey: deviceKey("customer"),
          seenFee: withdrawQuote.fee,
        },
      });
      payoutKey.current = "";
      setPayoutAmount("");
      setPayoutWallet("");
      setWithdrawOpen(false);
      setNotice(
        row.duplicate
          ? "هذا الطلب مسجّل مسبقاً."
          : withdrawQuote.fee > 0
            ? `حُجز ${iqd(withdrawQuote.earnedPart + withdrawQuote.idlePart)}. الخصم ${iqd(withdrawQuote.fee)}. يصلك ${iqd(withdrawQuote.payout)} بعد موافقة المالك.`
            : `حُجز ${iqd(withdrawQuote.payout)} بلا خصم لأنه أجر شغل. يصلك المبلغ كاملاً بعد موافقة المالك.`,
      );
      await loadWallet();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "تعذر إتمام السحب.");
    } finally {
      setPayoutBusy(false);
    }
  }

  async function loadCards() {
    if (!registered) return;
    try {
      const rows = await myCustomerCards({ data: { phone: cleanPhone, deviceKey: deviceKey("customer") } });
      setMyCards(rows ?? []);
    } catch {
      setMyCards([]);
    }
  }

  async function handleRedeemCard() {
    if (cardBusy || !registered) return;
    setCardBusy(true);
    setError("");
    setNotice("");
    try {
      const row = await redeemCustomerCard({
        data: { phone: cleanPhone, code: cardCode, deviceKey: deviceKey("customer") },
      });
      setCardCode("");
      setNotice(`أُضيفت بطاقة حرفة: ${iqd(row.added)}. يمكنك تحويل المبلغ للكابتن من الطلب.`);
      await loadWallet();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "البطاقة لم تُقبل.");
    } finally {
      setCardBusy(false);
    }
  }

  return (
    <Shell>
      <div className="mx-auto max-w-lg px-4 py-6 font-sans antialiased" dir="rtl">
        <h1 className="text-xl font-extrabold tracking-tight text-[#10233d]">محفظتي الرقمية</h1>
        <p className="mt-1 text-xs text-stone">إدارة رصيدك، الشحن الفوري عبر زين كاش، وسحب الأرباح بكل سهولة.</p>

        {notice && (
          <div role="status" className="mt-3.5 flex items-center gap-2 rounded-2xl bg-[#146c36] px-4 py-3 text-xs font-bold text-white shadow-sm">
            <CheckCircle2 className="size-4 shrink-0" />
            <span>{notice}</span>
          </div>
        )}
        {error && (
          <div role="alert" className="mt-3.5 rounded-2xl bg-[#9f1d1d] px-4 py-3 text-xs font-bold text-white shadow-sm">
            {error}
          </div>
        )}

        {/* 1. Balance Card at the Top */}
        <div className="mt-5 overflow-hidden rounded-[2rem] bg-[#10233d] p-6 text-white shadow-md">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3 py-1 text-xs font-bold">
              <Wallet className="size-4" />
              الرصيد المتاح
            </span>
            <span className="font-mono text-xs text-white/70" dir="ltr">{cleanPhone || "—"}</span>
          </div>
          <div className="mt-5">
            <p className="text-4xl font-black tracking-tight" dir="ltr">
              {loading && !wallet ? "…" : iqd(Math.max(0, (wallet?.balance ?? 0) - (wallet?.pending ?? 0)))}
            </p>
            {(wallet?.pending ?? 0) > 0 && (
              <p className="mt-2 text-xs text-white/75">محجوز بانتظار موافقة المالك: {iqd(wallet?.pending ?? 0)}. لا يُخصم إلا بعد التحويل.</p>
            )}
          </div>
        </div>

        {/* 2. Action Buttons right below */}
        <div className="mt-4 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => {
              setCardOpen(false);
              setTopupOpen(true);
              setNotice("");
              setError("");
            }}
            className="flex h-14 flex-col items-center justify-center rounded-2xl bg-[#10233d] text-sm font-bold text-white shadow-sm"
          >
            <span>الدفع أونلاين</span>
            <span className="text-[10px] font-medium text-white/70">شحن زين كاش</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTopupOpen(false);
              setCardOpen((open) => !open);
              setNotice("");
              setError("");
              void loadCards();
            }}
            className="flex h-14 flex-col items-center justify-center rounded-2xl bg-[#7a5c0a] text-sm font-bold text-white shadow-sm"
          >
            <span>دفع بطاقة حرفة</span>
            <span className="text-[10px] font-medium text-white/80">رمز جاهز</span>
          </button>
        </div>

        {cardOpen && (
          <div className="mt-3 grid gap-3 rounded-3xl bg-white p-4 ring-1 ring-[#7a5c0a]/30">
            <p className="text-sm font-bold text-[#7a5c0a]">بطاقة حرفة</p>
            <p className="text-xs leading-5 text-stone">اكتب رمز البطاقة الجاهزة فيزيد رصيدك. لا يوجد تحويل يدوي ولا رقم عملية. الشحن الجديد من زر الدفع أونلاين.</p>
            <input
              value={cardCode}
              dir="ltr"
              autoCapitalize="characters"
              onChange={(event) => {
                const clean = event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "");
                const body = clean.startsWith("HRF") ? clean.slice(3) : clean;
                const left = body.slice(0, 4);
                const right = body.slice(4, 8);
                setCardCode(left ? `HRF-${left}${right ? `-${right}` : ""}` : "");
              }}
              placeholder="HRF-XXXX-XXXX"
              className="h-12 rounded-xl bg-[#f7f5f0] px-3 text-center text-base font-bold tracking-wide ring-1 ring-line"
            />
            <button
              type="button"
              disabled={cardBusy || !/^HRF-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(cardCode)}
              onClick={() => void handleRedeemCard()}
              className="h-12 rounded-xl bg-[#146c36] text-sm font-bold text-white disabled:opacity-50"
            >
              {cardBusy ? "جارٍ الإضافة…" : "إضافة البطاقة"}
            </button>
            {myCards.length > 0 && (
              <ul className="grid gap-2">
                {myCards.slice(0, 3).map((card) => (
                  <li key={card.id} className="flex items-center justify-between rounded-xl bg-sand/40 px-3 py-2 text-xs">
                    <span className="font-bold">{iqd(card.amount)}</span>
                    <span className="text-stone">{card.status === "PENDING" ? "بانتظار التأكيد" : card.code ? card.code : "تمت"}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {isCaptainOrProvider ? (
          <button
            type="button"
            onClick={() => {
              setWithdrawOpen(true);
              setNotice("");
              setError("");
            }}
            className="mt-3 flex h-12 w-full items-center justify-center rounded-2xl bg-white text-sm font-bold text-[#10233d] ring-1 ring-line"
          >
            سحب الرصيد
          </button>
        ) : null}

        {/* Graphical Earnings & Spending Analytics */}
        <EarningsAnalytics mode={isCaptainOrProvider ? "captain" : "customer"} />

        {/* 3. Transaction History */}
        <div className="mt-6">
          <h2 className="text-sm font-extrabold text-[#10233d]">سجل الحركات</h2>
          <div className="mt-3 grid gap-2.5">
            {!wallet || wallet.transactions.length === 0 ? (
              <div className="rounded-2xl bg-white p-6 text-center text-xs text-stone ring-1 ring-line">
                لا توجد حركات مالية مسجلة حتى الآن.
              </div>
            ) : (
              wallet.transactions.map((tx) => {
                const isAdd = tx.amount > 0 && tx.kind !== "PAYOUT" && tx.kind !== "DEBIT";
                return (
                  <div key={tx.id || tx.createdAt} className="flex items-center justify-between rounded-2xl bg-white p-3.5 ring-1 ring-line/80 shadow-xs">
                    <div className="flex items-center gap-3">
                      <div className={cn("flex size-10 items-center justify-center rounded-xl", isAdd ? "bg-[#e8f7ee] text-[#146c36]" : "bg-[#fde8e8] text-[#9f1d1d]")}>
                        {isAdd ? <ArrowDownLeft className="size-5" /> : <ArrowUpRight className="size-5" />}
                      </div>
                      <div>
                        <p className="text-xs font-bold text-[#10233d]">{tx.note || tx.reference || tx.kind}</p>
                        <p className="mt-0.5 text-[11px] text-stone">{formatDay(tx.createdAt)}</p>
                      </div>
                    </div>
                    <p dir="ltr" className={cn("font-mono text-sm font-black", isAdd ? "text-[#146c36]" : "text-[#9f1d1d]")}>
                      {isAdd ? "+" : "-"}{iqd(Math.abs(tx.amount))}
                    </p>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Top Up Modal / Bottom Sheet */}
        {topupOpen && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-4 backdrop-blur-xs">
            <div className="w-full max-w-md rounded-t-[2.5rem] sm:rounded-3xl bg-white p-6 shadow-2xl animate-in fade-in zoom-in-95 duration-200">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-extrabold text-[#10233d]">شحن الرصيد عبر زين كاش</h3>
                <button
                  type="button"
                  onClick={() => setTopupOpen(false)}
                  className="flex size-9 items-center justify-center rounded-full bg-sand text-stone hover:bg-stone/10"
                >
                  <X className="size-5" />
                </button>
              </div>

              <p className="mt-1 text-xs text-stone">اختر المبلغ أو أدخل مبلغاً مخصصاً، ثم تابع الدفع الآمن.</p>

              <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {CUSTOMER_TOPUP_AMOUNTS.map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => {
                      setPack(val);
                      setCustomAmount("");
                    }}
                    className={
                      pack === val && !customAmount
                        ? "h-12 rounded-2xl bg-[#10233d] text-xs font-bold text-white shadow-xs"
                        : "h-12 rounded-2xl bg-[#f7f9fd] text-xs font-bold text-[#10233d] ring-1 ring-line"
                    }
                  >
                    {iqd(val)}
                  </button>
                ))}
              </div>

              <div className="mt-3">
                <label className="text-xs font-bold text-stone">أو أدخل مبلغاً مخصصاً (د.ع)</label>
                <input
                  inputMode="numeric"
                  value={customAmount}
                  onChange={(e) => setCustomAmount(e.target.value.replace(/\D/g, "").slice(0, 8))}
                  placeholder="مثلاً: 20000"
                  className="mt-1 h-12 w-full rounded-xl bg-[#f7f9fd] px-3 text-sm font-bold ring-1 ring-line outline-none focus:ring-2 focus:ring-[#146c36]"
                />
              </div>

              <div className="mt-5">
                <button
                  type="button"
                  disabled={gatewayBusy}
                  onClick={() => void handleGatewayTopUp()}
                  className="flex h-13 w-full items-center justify-center gap-2 rounded-2xl bg-[#ffe14a] text-sm font-extrabold text-[#1c1712] shadow-md transition-transform active:scale-95 disabled:opacity-50"
                >
                  <img src="/zaincash-mark.svg" alt="" width={112} height={32} className="h-7 w-auto" />
                  {gatewayBusy ? "جارٍ التحويل لبوابة زين كاش…" : `دفع وتعبئة ${iqd(selectedAmount)} عبر زين كاش`}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Withdraw Modal (Captains / Providers only) */}
        {withdrawOpen && isCaptainOrProvider && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-4 backdrop-blur-xs">
            <div className="w-full max-w-md rounded-t-[2.5rem] sm:rounded-3xl bg-white p-6 shadow-2xl animate-in fade-in zoom-in-95 duration-200">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-extrabold text-[#10233d]">سحب الرصيد والأرباح</h3>
                <button
                  type="button"
                  onClick={() => setWithdrawOpen(false)}
                  className="flex size-9 items-center justify-center rounded-full bg-sand text-stone hover:bg-stone/10"
                >
                  <X className="size-5" />
                </button>
              </div>

              <p className="mt-1 text-xs text-stone">
                الرصيد القابل للسحب: <span className="font-bold text-[#146c36]">{iqd(Math.max(0, (wallet?.balance ?? 0) - (wallet?.pending ?? 0)))}</span>
              </p>
              <p className="text-[11px] leading-5 text-stone">أجر الشغل يُسحب كاملاً. الشحن غير المستخدم يُخصم منه ٢٪ قبل التحويل، والرقم يظهر قبل التأكيد.</p>

              <div className="mt-4 grid gap-3">
                <div className="grid grid-cols-2 gap-2">
                  {(Object.keys(USER_PAYOUT_LABEL) as UserPayoutMethod[]).map((id) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setRail(id)}
                      className={rail === id ? "h-11 rounded-xl bg-[#10233d] text-xs font-bold text-white" : "h-11 rounded-xl bg-[#f7f9fd] text-xs font-bold text-[#10233d] ring-1 ring-line"}
                    >
                      {USER_PAYOUT_LABEL[id]}
                    </button>
                  ))}
                </div>

                <div>
                  <label className="text-xs font-bold text-stone">المبلغ المطلوب سحبه (د.ع)</label>
                  <input
                    inputMode="numeric"
                    value={payoutAmount}
                    onChange={(e) => setPayoutAmount(e.target.value.replace(/\D/g, "").slice(0, 9))}
                    placeholder="مثلاً: 25000"
                    className="mt-1 h-12 w-full rounded-xl bg-[#f7f9fd] px-3 text-sm font-bold ring-1 ring-line outline-none focus:ring-2 focus:ring-[#146c36]"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-stone">رقم محفظة الاستلام (زين كاش أو سوبر كي)</label>
                  <input
                    inputMode="numeric"
                    dir="ltr"
                    value={payoutWallet}
                    onChange={(e) => setPayoutWallet(e.target.value.replace(/\D/g, "").slice(0, 11))}
                    placeholder="07xxxxxxxxx"
                    className="mt-1 h-12 w-full rounded-xl bg-[#f7f9fd] px-3 text-sm font-bold ring-1 ring-line outline-none focus:ring-2 focus:ring-[#146c36]"
                  />
                </div>

                {withdrawQuote?.ok ? (
                  <p className="rounded-xl bg-[#fff6df] px-3 py-2 text-xs font-bold leading-5 text-[#10233d]">
                    يُحجز {iqd(withdrawQuote.earnedPart + withdrawQuote.idlePart)}.
                    {withdrawQuote.earnedPart > 0 ? ` أجر بلا خصم ${iqd(withdrawQuote.earnedPart)}.` : ""}
                    {withdrawQuote.idlePart > 0 ? ` شحن غير مستخدم ${iqd(withdrawQuote.idlePart)} وخصمه ${iqd(withdrawQuote.fee)} (${withdrawQuote.rate}٪).` : ""}
                    {" "}يصلك {iqd(withdrawQuote.payout)}.
                  </p>
                ) : payoutAmount ? (
                  <p className="text-xs font-bold text-[#9f1d1d]">اكتب المبلغ وانتظر ظهور الخصم قبل التأكيد.</p>
                ) : null}

                <button
                  type="button"
                  disabled={payoutBusy || Math.max(0, (wallet?.balance ?? 0) - (wallet?.pending ?? 0)) < 1000 || !withdrawQuote?.ok}
                  onClick={() => void handleWithdraw()}
                  className="mt-2 h-13 w-full rounded-2xl bg-[#146c36] text-sm font-extrabold text-white shadow-md transition-transform active:scale-95 disabled:opacity-50"
                >
                  {payoutBusy ? "جارٍ إرسال طلب السحب…" : withdrawQuote?.ok ? `تأكيد: يصلك ${iqd(withdrawQuote.payout)}` : "تأكيد طلب السحب"}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </Shell>
  );
}
