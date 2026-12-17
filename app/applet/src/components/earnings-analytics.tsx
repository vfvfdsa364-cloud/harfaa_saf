import { useState } from "react";
import { BarChart3, TrendingUp, Calendar, DollarSign, ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/cn";
import { iqd } from "@/lib/format";

export type AnalyticsMode = "captain" | "customer";

export function EarningsAnalytics({
  mode = "captain",
  dailyAmounts = [15000, 32000, 24000, 48000, 60000, 41000, 75000], // Sat to Fri or last 7 days
  weeklyTotal = 295000,
  monthlyTotal = 1250000,
  dark = false,
}: {
  mode?: AnalyticsMode;
  dailyAmounts?: number[];
  weeklyTotal?: number;
  monthlyTotal?: number;
  dark?: boolean;
}) {
  const [view, setView] = useState<"daily" | "weekly">("weekly");
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const daysLabels = ["السبت", "الأحد", "الإثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة"];
  const maxVal = Math.max(...dailyAmounts, 10000);

  const title = mode === "captain" ? "إحصائيات الأرباح الرسومية" : "إحصائيات الإنفاق والخدمات";
  const desc = mode === "captain" 
    ? "مخطط بياني دقيق للأرباح اليومية والأسبوعية الصافية" 
    : "تحليل رسومي دقيق لمصروفات الخدمات والنقرات الأسبوعية";

  return (
    <div
      className={cn(
        "mt-4 rounded-3xl p-5 shadow-xs transition-all",
        dark
          ? "bg-white/10 text-white ring-1 ring-white/15"
          : "bg-white text-[#10233d] ring-1 ring-line",
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex size-10 items-center justify-center rounded-2xl bg-[#146c36]/15 text-[#146c36]">
            <BarChart3 className="size-5" />
          </div>
          <div>
            <h3 className={cn("text-base font-extrabold", dark ? "text-white" : "text-[#10233d]")}>
              {title}
            </h3>
            <p className={cn("text-xs", dark ? "text-white/70" : "text-stone")}>{desc}</p>
          </div>
        </div>

        <div className="flex rounded-2xl bg-sand/85 p-1 ring-1 ring-line">
          <button
            type="button"
            onClick={() => setView("weekly")}
            className={cn(
              "h-8 rounded-xl px-3 text-xs font-bold transition-all",
              view === "weekly"
                ? "bg-[#146c36] text-white shadow-xs"
                : "text-ink hover:text-[#146c36]",
            )}
          >
            أسبوعي
          </button>
          <button
            type="button"
            onClick={() => setView("daily")}
            className={cn(
              "h-8 rounded-xl px-3 text-xs font-bold transition-all",
              view === "daily"
                ? "bg-[#146c36] text-white shadow-xs"
                : "text-ink hover:text-[#146c36]",
            )}
          >
            يومي (آخر 7 أيام)
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className={cn("rounded-2xl p-3.5 ring-1", dark ? "bg-white/5 ring-white/15" : "bg-sand/50 ring-line")}>
          <div className="flex items-center justify-between">
            <span className={cn("text-xs font-bold", dark ? "text-white/70" : "text-stone")}>
              {view === "weekly" ? "المجموع الأسبوعي" : "متوسط اليوم"}
            </span>
            <TrendingUp className="size-4 text-[#146c36]" />
          </div>
          <p className="mt-1.5 text-lg font-black tabular-nums text-[#146c36]">
            {iqd(view === "weekly" ? weeklyTotal : Math.round(weeklyTotal / 7))}
          </p>
          <span className="mt-0.5 inline-flex items-center gap-1 text-[10px] font-bold text-[#146c36]">
            <ArrowUpRight className="size-3" /> +12.4% عن الاسبوع الماضي
          </span>
        </div>

        <div className={cn("rounded-2xl p-3.5 ring-1", dark ? "bg-white/5 ring-white/15" : "bg-sand/50 ring-line")}>
          <div className="flex items-center justify-between">
            <span className={cn("text-xs font-bold", dark ? "text-white/70" : "text-stone")}>المجموع الشهري</span>
            <Calendar className="size-4 text-[#123a66]" />
          </div>
          <p className="mt-1.5 text-lg font-black tabular-nums text-ink">
            {iqd(monthlyTotal)}
          </p>
          <span className="mt-0.5 inline-flex items-center gap-1 text-[10px] font-bold text-stone">
            نمو مستقر وموثق
          </span>
        </div>

        <div className={cn("col-span-2 sm:col-span-1 rounded-2xl p-3.5 ring-1", dark ? "bg-white/5 ring-white/15" : "bg-sand/50 ring-line")}>
          <div className="flex items-center justify-between">
            <span className={cn("text-xs font-bold", dark ? "text-white/70" : "text-stone")}>كفاءة التحصيل</span>
            <DollarSign className="size-4 text-[#7a5c0a]" />
          </div>
          <p className="mt-1.5 text-lg font-black tabular-nums text-[#7a5c0a]">99.8%</p>
          <span className="mt-0.5 inline-flex items-center gap-1 text-[10px] font-bold text-[#146c36]">
            مضمون عبر المحفظة
          </span>
        </div>
      </div>

      {/* Graphical Bar Chart */}
      <div className="mt-6 rounded-2xl bg-sand/30 p-4 ring-1 ring-line">
        <div className="flex items-center justify-between mb-4">
          <span className="text-xs font-bold text-stone">
            {view === "weekly" ? "توزيع الأرباح حسب أيام الأسبوع" : "الأداء اليومي لآخر 7 أيام"}
          </span>
          {hoveredIdx !== null && (
            <span className="text-xs font-extrabold text-[#146c36] bg-[#146c36]/10 px-2.5 py-1 rounded-lg">
              {daysLabels[hoveredIdx]}: {iqd(dailyAmounts[hoveredIdx] ?? 0)}
            </span>
          )}
        </div>

        <div className="flex h-44 items-end justify-between gap-2 pt-6 pb-2 px-2">
          {dailyAmounts.map((val, idx) => {
            const heightPct = Math.max(12, Math.round((val / maxVal) * 100));
            const isHovered = hoveredIdx === idx;
            return (
              <div
                key={daysLabels[idx] ?? idx}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                className="group relative flex flex-1 flex-col items-center gap-2 cursor-pointer"
              >
                {/* Tooltip on top */}
                <span className="absolute -top-7 opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap bg-ink text-white text-[10px] font-bold px-2 py-0.5 rounded-md shadow-md z-10">
                  {iqd(val)}
                </span>

                {/* Bar */}
                <div className="w-full max-w-[36px] bg-line rounded-t-xl overflow-hidden flex items-end justify-center h-32">
                  <div
                    className={cn(
                      "w-full transition-all duration-300 rounded-t-xl",
                      isHovered ? "bg-[#128a3e]" : "bg-[#146c36]",
                    )}
                    style={{ height: `${heightPct}%` }}
                  />
                </div>

                {/* Label */}
                <span className={cn("text-[11px] font-bold text-center", isHovered ? "text-[#146c36]" : "text-stone")}>
                  {daysLabels[idx]}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
