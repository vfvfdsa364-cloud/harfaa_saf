import { Link } from "@tanstack/react-router";
import { CheckCircle2, Wallet } from "lucide-react";
import { useState } from "react";
import { payCaptainOnline, readCustomerWallet, redeemCustomerCard } from "@/lib/customer-wallet";
import { deviceKey } from "@/lib/device-key";
import { iqd } from "@/lib/format";
import { useApp } from "@/lib/store";

export function OrderOnlinePay({
  orderId,
  captainName,
  captainPhone,
  suggestedAmount,
  paidOnline,
  paidOnlineAmount,
}: {
  orderId: string;
  captainName: string;
  captainPhone: string;
  suggestedAmount: number;
  paidOnline?: boolean;
  paidOnlineAmount?: number;
}) {
  const customerPhone = useApp((s) => s.phone);
  const [mode, setMode] = useState<"online" | "card" | null>(null);
  const [walletBalance, setWalletBalance] = useState<number | null>(null);
  const [amountInput, setAmountInput] = useState(() => (suggestedAmount >= 1000 ? String(Math.round(suggestedAmount)) : ""));
  const [loadingBalance, setLoadingBalance] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [paidNow, setPaidNow] = useState<number | null>(null);
  const [cardCode, setCardCode] = useState("");
  const [cardBusy, setCardBusy] = useState(false);

  if (!captainPhone || !/^07\d{9}$/.test(captainPhone.replace(/\s/g, ""))) {
    return null;
  }

  const alreadyPaidAmount = paidNow ?? (paidOnline ? paidOnlineAmount || suggestedAmount : null);
  if (paidOnline || paidNow !== null) {
    return (
      <div className="mt-3 flex items-center justify-between gap-2 rounded-2xl bg-[#e7f6ee] px-3 py-2.5 text-[#146c36] ring-1 ring-[#146c36]/30">
        <span className="flex items-center gap-2 text-xs font-bold">
          <CheckCircle2 className="size-4 shrink-0" />
          تم الدفع أونلاين للكابتن من محفظتك الرقمية
        </span>
        {alreadyPaidAmount && alreadyPaidAmount > 0 ? (
          <span className="shrink-0 text-xs font-bold">{iqd(alreadyPaidAmount)}</span>
        ) : null}
      </div>
    );
  }

  async function loadBalance() {
    const cleanPhone = customerPhone.replace(/\s/g, "");
    if (!/^07\d{9}$/.test(cleanPhone)) return;
    setLoadingBalance(true);
    try {
      const wallet = await readCustomerWallet({
        data: { phone: cleanPhone, deviceKey: deviceKey("customer") },
      });
      setWalletBalance(wallet.balance);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "تعذر قراءة رصيد محفظتك.");
    } finally {
      setLoadingBalance(false);
    }
  }

  function choose(next: "online" | "card") {
    setMode(next);
    setError("");
    setNotice("");
    if (suggestedAmount >= 1000 && !amountInput) setAmountInput(String(Math.round(suggestedAmount)));
    if (walletBalance === null) void loadBalance();
  }

  async function addCard() {
    if (cardBusy) return;
    const cleanPhone = customerPhone.replace(/\s/g, "");
    if (!/^07\d{9}$/.test(cleanPhone)) {
      setError("سجّل رقم هاتفك أولاً.");
      return;
    }
    if (!/^HRF-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(cardCode)) {
      setError("رمز البطاقة غير صحيح.");
      return;
    }
    setCardBusy(true);
    setError("");
    setNotice("");
    try {
      const row = await redeemCustomerCard({
        data: { phone: cleanPhone, code: cardCode, deviceKey: deviceKey("customer") },
      });
      setWalletBalance(row.balance);
      setCardCode("");
      setNotice(`أُضيفت البطاقة إلى محفظتك: ${iqd(row.added)}. حوّل المبلغ للكابتن من هنا.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "البطاقة لم تُقبل.");
    } finally {
      setCardBusy(false);
    }
  }

  async function submitPay() {
    if (busy) return;
    const cleanPhone = customerPhone.replace(/\s/g, "");
    if (!/^07\d{9}$/.test(cleanPhone)) {
      setError("سجّل رقم هاتفك أولاً لاستخدام المحفظة الرقمية.");
      return;
    }
    const parsedAmount = Math.round(Number(amountInput.replace(/[^\d]/g, "")) || 0);
    if (parsedAmount < 1000) {
      setError("أدخل مبلغ الخدمة (1,000 دينار على الأقل).");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const res = await payCaptainOnline({
        data: {
          jobId: orderId,
          amount: parsedAmount,
          phone: cleanPhone,
          deviceKey: deviceKey("customer"),
        },
      });
      setWalletBalance(res.customerBalance);
      setPaidNow(res.grossAmount);
      useApp.setState((state) => ({
        requests: state.requests.map((item) =>
          item.id === orderId
            ? {
                ...item,
                paidOnline: true,
                paidOnlineAmount: res.grossAmount,
                paidOnlineNet: res.captainNet,
                paidOnlineFee: res.commission,
                paidOnlineAt: res.paidAt,
              }
            : item,
        ),
      }));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "تعذر إتمام الدفع أونلاين.");
    } finally {
      setBusy(false);
    }
  }

  const parsedAmount = Math.round(Number(amountInput.replace(/[^\d]/g, "")) || 0);
  const lowBalance = walletBalance !== null && parsedAmount > 0 && walletBalance < parsedAmount;

  return (
    <div className="mt-3 rounded-2xl bg-[#f3f6fa] p-3 ring-1 ring-[#10233d]/15">
      <p className="text-xs font-bold text-[#10233d]">ادفع للكابتن {captainName || ""}</p>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => choose("online")}
          className={mode === "online" ? "h-12 rounded-xl bg-[#10233d] text-xs font-bold text-white" : "h-12 rounded-xl bg-white text-xs font-bold text-[#10233d] ring-1 ring-line"}
        >
          الدفع أونلاين
        </button>
        <button
          type="button"
          onClick={() => choose("card")}
          className={mode === "card" ? "h-12 rounded-xl bg-[#7a5c0a] text-xs font-bold text-white" : "h-12 rounded-xl bg-white text-xs font-bold text-[#7a5c0a] ring-1 ring-[#7a5c0a]/40"}
        >
          دفع بطاقة حرفة
        </button>
      </div>

      {mode === "card" && (
        <div className="mt-3 grid gap-2 border-t border-line pt-3">
          <p className="text-[11px] leading-5 text-stone">اكتب رمز البطاقة. يزيد رصيد محفظتك، ثم تحوّل المبلغ المتفق عليه للكابتن.</p>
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
            className="h-11 rounded-xl bg-white px-3 text-center text-sm font-bold tracking-wide ring-1 ring-line"
          />
          <button
            type="button"
            disabled={cardBusy || !/^HRF-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(cardCode)}
            onClick={() => void addCard()}
            className="h-11 rounded-xl bg-[#7a5c0a] text-xs font-bold text-white disabled:opacity-50"
          >
            {cardBusy ? "جارٍ الإضافة…" : "إضافة البطاقة"}
          </button>
          <Link to="/wallet" className="text-center text-[11px] font-bold text-[#10233d] underline">
            لا تملك رمزاً؟ اشحن بطاقة حرفة من المحفظة
          </Link>
        </div>
      )}

      {(mode === "online" || (mode === "card" && walletBalance !== null)) && (
        <div className="mt-3 grid gap-2 border-t border-line pt-3">
          <div className="flex items-center justify-between rounded-xl bg-white px-3 py-2 text-xs ring-1 ring-line">
            <span className="flex items-center gap-1.5 text-stone">
              <Wallet className="size-3.5 text-[#10233d]" />
              رصيد محفظتك
            </span>
            <span className="font-bold text-[#10233d]">
              {loadingBalance ? "جاري الفحص…" : walletBalance !== null ? iqd(walletBalance) : "—"}
            </span>
          </div>

          <label className="text-xs font-bold text-ink">
            المبلغ المحوّل للكابتن
            <input
              inputMode="numeric"
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value.replace(/[^\d]/g, "").slice(0, 7))}
              placeholder="مثلاً 25000"
              className="mt-1 h-11 w-full rounded-xl bg-white px-3 text-sm font-bold ring-1 ring-line"
            />
          </label>

          {lowBalance && (
            <div className="rounded-xl bg-[#fff4e5] px-3 py-2 text-xs font-bold text-[#9f1d1d]">
              الرصيد لا يكفي.{" "}
              <button type="button" onClick={() => choose("card")} className="underline">
                أضف بطاقة حرفة
              </button>
              {" "}أو{" "}
              <Link to="/wallet" className="underline text-[#10233d]">
                اشحن أونلاين
              </Link>
            </div>
          )}

          {notice && <p className="text-xs font-bold text-[#146c36]">{notice}</p>}
          {error && <p className="text-xs font-bold text-[#9f1d1d]">{error}</p>}

          <button
            type="button"
            disabled={busy || parsedAmount < 1000 || lowBalance}
            onClick={() => void submitPay()}
            className="h-11 rounded-xl bg-[#146c36] text-xs font-bold text-white disabled:opacity-50"
          >
            {busy ? "جاري التحويل…" : `تحويل للكابتن ${parsedAmount >= 1000 ? iqd(parsedAmount) : ""}`}
          </button>
        </div>
      )}
      {mode === null && error && <p className="mt-2 text-xs font-bold text-[#9f1d1d]">{error}</p>}
    </div>
  );
}
