import { Briefcase, CalendarDays, Clock, HardHat, Minus, Plus, Users } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { iqd } from "@/lib/format";
import {
  calculateGeneralWorkerQuote,
  GENERAL_WORKER_MAX_COUNT,
  GENERAL_WORKER_MAX_HOURS,
  GENERAL_WORKER_MIN_COUNT,
  GENERAL_WORKER_MIN_HOURS,
  GENERAL_WORKER_MODES,
  GENERAL_WORKER_QUICK_COUNTS,
  GENERAL_WORKER_QUICK_HOURS,
  type GeneralWorkerMode,
  type GeneralWorkerQuote,
} from "@/lib/general-worker";

type Props = {
  onQuoteChange: (quote: GeneralWorkerQuote) => void;
};

const MODE_ICON = {
  daily: CalendarDays,
  hourly: Clock,
  lump: Briefcase,
} as const;

export function GeneralWorkerPanel({ onQuoteChange }: Props) {
  const [mode, setMode] = useState<GeneralWorkerMode>("daily");
  const [workers, setWorkers] = useState<number>(1);
  const [hours, setHours] = useState<number>(3);

  const onQuoteChangeRef = useRef(onQuoteChange);
  onQuoteChangeRef.current = onQuoteChange;

  const quote = useMemo(
    () => calculateGeneralWorkerQuote({ mode, workers, hours }),
    [mode, workers, hours],
  );

  useEffect(() => {
    onQuoteChangeRef.current(quote);
  }, [quote]);

  return (
    <section
      aria-label="خيارات العامل العام"
      className="grid w-full min-w-0 gap-3 rounded-2xl bg-[#f4f8fc] p-3 text-[#10233d] ring-1 ring-[#8eb4d4]"
    >
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <HardHat className="size-4 shrink-0 text-[#123a66]" />
          <p className="min-w-0 truncate text-xs font-extrabold text-[#10233d]">نظام العمل وعدد العمال</p>
        </div>
        <span className="shrink-0 rounded-lg bg-[#123a66] px-2 py-0.5 text-[11px] font-bold text-white">
          {quote.modeLabel} · {quote.workersLabel}
        </span>
      </div>

      {/* نظام العمل: يومية / ساعات / قطعية */}
      <div className="grid min-w-0 gap-1.5">
        <p className="text-[11px] font-bold text-[#4e5d6e]">اختر نظام الحساب</p>
        <div className="grid w-full min-w-0 grid-cols-[repeat(3,minmax(0,1fr))] gap-1.5">
          {GENERAL_WORKER_MODES.map((item) => {
            const Icon = MODE_ICON[item.id];
            const active = mode === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => setMode(item.id)}
                className={cn(
                  "flex min-w-0 shrink flex-col items-center justify-center gap-1 rounded-xl px-1.5 py-2 text-center transition",
                  active
                    ? "bg-[#146c36] text-white shadow-xs"
                    : "bg-white text-[#10233d] ring-1 ring-[#8eb4d4]",
                )}
              >
                <Icon className="size-4 shrink-0" />
                <span className="max-w-full truncate text-[11px] font-extrabold leading-tight sm:text-xs">{item.label}</span>
                <span
                  className={cn(
                    "max-w-full truncate text-[9px] font-semibold leading-tight sm:text-[10px]",
                    active ? "text-white/85" : "text-[#4e5d6e]",
                  )}
                >
                  {item.id === "daily"
                    ? "٢٥ ألف/يوم"
                    : item.id === "hourly"
                      ? "٥ آلاف/ساعة"
                      : "مبلغ ثابت"}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* عدد الساعات عند اختيار نظام الساعات */}
      {mode === "hourly" && (
        <div className="grid min-w-0 gap-1.5 rounded-xl bg-white p-2.5 ring-1 ring-[#8eb4d4]/70">
          <div className="flex min-w-0 items-center justify-between gap-2">
            <span className="flex min-w-0 items-center gap-1 text-xs font-bold text-[#10233d]">
              <Clock className="size-3.5 shrink-0 text-[#123a66]" />
              <span className="truncate">كم ساعة تحتاج؟</span>
            </span>
            <span className="shrink-0 text-xs font-extrabold text-[#123a66]">{quote.hoursLabel}</span>
          </div>
          <div className="flex min-w-0 items-center justify-between gap-1.5">
            <div className="flex min-w-0 flex-1 flex-wrap gap-1.5">
              {GENERAL_WORKER_QUICK_HOURS.map((h) => (
                <button
                  key={h}
                  type="button"
                  onClick={() => setHours(h)}
                  className={cn(
                    "h-9 min-w-8 shrink rounded-lg px-2 text-xs font-bold tabular-nums transition",
                    hours === h
                      ? "bg-[#123a66] text-white"
                      : "bg-[#e7f1fa] text-[#10233d] ring-1 ring-[#8eb4d4]/60",
                  )}
                >
                  {h}
                </button>
              ))}
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                aria-label="تقليل الساعات"
                disabled={hours <= GENERAL_WORKER_MIN_HOURS}
                onClick={() => setHours((v) => Math.max(GENERAL_WORKER_MIN_HOURS, v - 1))}
                className="flex size-9 items-center justify-center rounded-lg bg-[#e7f1fa] text-[#10233d] ring-1 ring-[#8eb4d4] disabled:opacity-40"
              >
                <Minus className="size-3.5" />
              </button>
              <button
                type="button"
                aria-label="زيادة الساعات"
                disabled={hours >= GENERAL_WORKER_MAX_HOURS}
                onClick={() => setHours((v) => Math.min(GENERAL_WORKER_MAX_HOURS, v + 1))}
                className="flex size-9 items-center justify-center rounded-lg bg-[#e7f1fa] text-[#10233d] ring-1 ring-[#8eb4d4] disabled:opacity-40"
              >
                <Plus className="size-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* كم عامل يحتاج الزبون */}
      <div className="grid min-w-0 gap-1.5 rounded-xl bg-white p-2.5 ring-1 ring-[#8eb4d4]/70">
        <div className="flex min-w-0 items-center justify-between gap-2">
          <span className="flex min-w-0 items-center gap-1 text-xs font-bold text-[#10233d]">
            <Users className="size-3.5 shrink-0 text-[#146c36]" />
            <span className="truncate">كم عامل تحتاج؟</span>
          </span>
          <span className="shrink-0 text-xs font-extrabold text-[#146c36]">{quote.workersLabel}</span>
        </div>
        <div className="flex min-w-0 items-center justify-between gap-1.5">
          <div className="flex min-w-0 flex-1 flex-wrap gap-1.5">
            {GENERAL_WORKER_QUICK_COUNTS.map((count) => (
              <button
                key={count}
                type="button"
                aria-pressed={workers === count}
                onClick={() => setWorkers(count)}
                className={cn(
                  "h-10 min-w-9 shrink rounded-xl px-2 text-sm font-extrabold tabular-nums transition",
                  workers === count
                    ? "bg-[#146c36] text-white shadow-xs"
                    : "bg-[#e7f1fa] text-[#10233d] ring-1 ring-[#8eb4d4]/60",
                )}
              >
                {count}
              </button>
            ))}
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              aria-label="تقليل عدد العمال"
              disabled={workers <= GENERAL_WORKER_MIN_COUNT}
              onClick={() => setWorkers((v) => Math.max(GENERAL_WORKER_MIN_COUNT, v - 1))}
              className="flex size-10 items-center justify-center rounded-xl bg-[#e7f1fa] text-[#10233d] ring-1 ring-[#8eb4d4] disabled:opacity-40"
            >
              <Minus className="size-4" />
            </button>
            <button
              type="button"
              aria-label="زيادة عدد العمال"
              disabled={workers >= GENERAL_WORKER_MAX_COUNT}
              onClick={() => setWorkers((v) => Math.min(GENERAL_WORKER_MAX_COUNT, v + 1))}
              className="flex size-10 items-center justify-center rounded-xl bg-[#e7f1fa] text-[#10233d] ring-1 ring-[#8eb4d4] disabled:opacity-40"
            >
              <Plus className="size-4" />
            </button>
          </div>
        </div>
      </div>

      {/* ملخص السعر التقديري */}
      <div className="flex min-w-0 items-center justify-between gap-2 rounded-xl bg-[#10233d] px-3 py-2 text-white">
        <div className="min-w-0 flex-1">
          <p className="truncate text-[11px] font-bold text-white/80">{quote.billingSummary}</p>
          <p className="truncate text-[10px] text-white/65">
            {quote.byTime ? "يعمل بعداد الوقت عند بدء الشغل" : "مبلغ مقطوع ثابت لا يتغير بالوقت"}
          </p>
        </div>
        <span className="shrink-0 rounded-lg bg-[#f0c014] px-2.5 py-1 text-xs font-extrabold tabular-nums text-[#1c1712]">
          {iqd(quote.recommended)}
        </span>
      </div>
    </section>
  );
}
