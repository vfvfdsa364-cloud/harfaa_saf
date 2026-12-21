import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { CaptainEarningsReport } from "@/captain/earnings-report";
import { EarningsAnalytics } from "@/components/earnings-analytics";
import { HarfaWallet } from "@/components/harfa-wallet";
import { Shell } from "@/components/shell";
import { cashCommission } from "@/lib/credit";
import { feeOfJob, jobAmount, waivedPayment } from "@/lib/earnings-report";
import { iqd, timeAgo } from "@/lib/format";
import { useApp } from "@/lib/store";

export function CaptainEarn() {
  const captain = useApp((s) => s.captain);
  const jobs = useApp((s) => s.captainJobs);
  const payments = useApp((s) => s.payments);
  const done = jobs.filter((job) => job.status === "done");
  const mine = captain ? payments.filter((pay) => pay.makerPhone === captain.phone || pay.makerName === captain.name) : [];
  const agreed = done.reduce((sum, job) => sum + jobAmount(job), 0);
  const fee = done.reduce((sum, job) => {
    const pay = mine.find((item) => item.requestId === job.requestId);
    return sum + feeOfJob(jobAmount(job), pay);
  }, 0);
  const paid = Math.max(0, agreed - fee);
  const now = Date.now();
  const weekStart = now - 7 * 24 * 60 * 60 * 1000;
  const monthStart = now - 30 * 24 * 60 * 60 * 1000;
  const netOf = (job: (typeof done)[number]) => {
    const pay = mine.find((item) => item.requestId === job.requestId);
    return Math.max(0, jobAmount(job) - feeOfJob(jobAmount(job), pay));
  };
  const weekNet = done.filter((job) => (job.syncedAt ?? job.createdAt) >= weekStart).reduce((sum, job) => sum + netOf(job), 0);
  const monthNet = done.filter((job) => (job.syncedAt ?? job.createdAt) >= monthStart).reduce((sum, job) => sum + netOf(job), 0);
  const weekDays = Array.from({ length: 7 }, (_, index) => {
    const day = new Date(now);
    day.setHours(0, 0, 0, 0);
    day.setDate(day.getDate() - (6 - index));
    const start = day.getTime();
    const end = start + 24 * 60 * 60 * 1000;
    return done
      .filter((job) => {
        const stamp = job.syncedAt ?? job.createdAt;
        return stamp >= start && stamp < end;
      })
      .reduce((sum, job) => sum + netOf(job), 0);
  });

  useEffect(() => {
    if (!captain) return;
    const finished = jobs.filter((job) => job.status === "done");
    let changed = false;
    const next = payments.map((pay) => {
      if (pay.makerPhone !== captain.phone && pay.makerName !== captain.name) return pay;
      if (waivedPayment(pay) || pay.fee > 0) return pay;
      const linked = finished.find((item) => item.requestId && item.requestId === pay.requestId);
      const only = !pay.requestId && finished.length === 1 ? finished[0] : undefined;
      const job = linked ?? only;
      if (!job) return pay;
      const amount = jobAmount(job) || Math.max(0, Math.round(pay.amount));
      const cut = cashCommission(amount);
      if (cut <= 0) return pay;
      changed = true;
      return {
        ...pay,
        amount,
        fee: cut,
        feeRate: 10,
        captainNet: Math.max(0, amount - cut),
        feeDeducted: true,
      };
    });
    if (changed) useApp.setState({ payments: next });
  }, [captain, jobs, payments]);

  const [moreJobs, setMoreJobs] = useState(false);
  const [morePays, setMorePays] = useState(false);
  const shownJobs = moreJobs ? done : done.slice(0, 3);
  const shownPays = morePays ? mine : mine.slice(0, 3);

  if (!captain) {
    return (
      <Shell>
        <Link to="/captain" className="font-semibold text-copper">
          سجّل حرفتك أولاً
        </Link>
      </Shell>
    );
  }

  return (
    <Shell>
      <HarfaWallet />
      <h1 className="mt-6 text-2xl font-bold">المستحقات والأرباح</h1>
      <p className="mt-1 text-sm text-stone">ملخص الشغل المكتمل والصافي بعد العمولة.</p>
      <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="rounded-3xl bg-paper p-4 ring-1 ring-line">
          <p className="text-sm text-stone">مستحق الشغل</p>
          <p className="mt-1 text-xl font-bold tabular-nums">{iqd(agreed)}</p>
        </div>
        <div className="rounded-3xl bg-paper p-4 ring-1 ring-line">
          <p className="text-sm text-stone">صافي الأرباح</p>
          <p className="mt-1 text-xl font-bold tabular-nums">{iqd(paid)}</p>
        </div>
        <div className="rounded-3xl bg-paper p-4 ring-1 ring-line">
          <p className="text-sm text-stone">العمولة المستقطعة</p>
          <p className="mt-1 text-xl font-bold tabular-nums">{iqd(fee)}</p>
        </div>
        <div className="rounded-3xl bg-paper p-4 ring-1 ring-line">
          <p className="text-sm text-stone">رصيد المحفظة</p>
          <p className="mt-1 text-xl font-bold tabular-nums">{iqd(captain.wallet ?? 0)}</p>
        </div>
      </div>

      <details className="mt-4 rounded-3xl bg-paper p-4 ring-1 ring-line">
        <summary className="cursor-pointer text-sm font-bold">تفاصيل الأرباح والرسوم</summary>
        <EarningsAnalytics mode="captain" weeklyTotal={weekNet} monthlyTotal={monthNet} dailyAmounts={weekDays} />
        <CaptainEarningsReport jobs={done} payments={mine} />
      </details>

      <div className="mt-6 flex items-center justify-between gap-3">
        <h2 className="font-bold">الطلبات المكتملة</h2>
        <span className="text-xs text-stone">{done.length}</span>
      </div>
      <ul className="mt-3 grid gap-2">
        {shownJobs.length === 0 && <li className="text-sm text-stone">ما اكتمل شغل بعد.</li>}
        {shownJobs.map((job) => (
          <li key={job.id}>
            <Link to="/captain/j/$id" params={{ id: job.id }} className="flex items-center justify-between gap-3 rounded-2xl bg-paper px-4 py-3 ring-1 ring-line">
              <span>
                <span className="block font-semibold">{job.customerName}</span>
                <span className="text-xs text-stone">{timeAgo(job.createdAt)}</span>
              </span>
              <span className="font-bold tabular-nums">{iqd(jobAmount(job))}</span>
            </Link>
          </li>
        ))}
      </ul>
      {done.length > 3 && (
        <button type="button" onClick={() => setMoreJobs((open) => !open)} className="mt-2 text-sm font-bold text-copper">
          {moreJobs ? "إخفاء القائمة" : `عرض الكل (${done.length})`}
        </button>
      )}
      <div className="mt-6 flex items-center justify-between gap-3">
        <h2 className="font-bold">الوصولات</h2>
        <span className="text-xs text-stone">{mine.length}</span>
      </div>
      <ul className="mt-3 grid gap-2">
        {shownPays.length === 0 && <li className="text-sm text-stone">لا يوجد إيصال باسمك بعد.</li>}
        {shownPays.map((pay) => {
          const cut = feeOfJob(pay.amount, pay);
          const net = waivedPayment(pay) ? pay.amount : Math.max(0, pay.amount - cut);
          return (
            <li key={pay.id}>
              <Link to="/receipt/$id" params={{ id: pay.id }} className="flex items-center justify-between gap-3 rounded-2xl bg-paper px-4 py-3 ring-1 ring-line">
                <span>
                  <span className="block font-semibold">{pay.customerName}</span>
                  <span className="text-xs text-stone">
                    عمولة {iqd(cut)}
                  </span>
                </span>
                <span className="font-bold tabular-nums">{iqd(net)}</span>
              </Link>
            </li>
          );
        })}
      </ul>
      {mine.length > 3 && (
        <button type="button" onClick={() => setMorePays((open) => !open)} className="mt-2 text-sm font-bold text-copper">
          {morePays ? "إخفاء الوصولات" : `عرض كل الوصولات (${mine.length})`}
        </button>
      )}
    </Shell>
  );
}
