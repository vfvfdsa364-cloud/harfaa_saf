import { Link, useRouterState } from "@tanstack/react-router";
import { Radio } from "lucide-react";
import { useSyncExternalStore } from "react";
import { cn } from "@/lib/cn";
import { getRadio, radioStation, stopRadio, subscribeRadio } from "@/lib/radio-player";

export function RadioLiveBar() {
  const radio = useSyncExternalStore(subscribeRadio, getRadio, getRadio);
  const path = useRouterState({ select: (state) => state.location.pathname });
  if (!radio.playing || path === "/settings") return null;
  const station = radioStation(radio.stationId);
  const floor = path.startsWith("/owner") || path.startsWith("/pay") || path === "/privacy" || path === "/terms" || path === "/refund" || path === "/delete";
  return (
    <div className={cn("radio-live", floor && "radio-live-floor")} dir="rtl">
      <div className="mx-auto flex max-w-6xl items-center gap-3 bg-[#10233d] px-3 py-2 text-white shadow-lg">
        <Link to="/settings" className="flex min-w-0 flex-1 items-center gap-2">
          <Radio className="size-4 shrink-0 text-[#f0c014]" />
          <span className="min-w-0">
            <span className="block truncate text-[11px] font-bold text-[#f0c014]">راديو حرفة يعمل في الخلفية</span>
            <span className="block truncate text-sm font-extrabold">{station.name}</span>
          </span>
        </Link>
        <button
          type="button"
          onClick={() => stopRadio()}
          className="h-10 shrink-0 rounded-xl bg-white px-3 text-xs font-extrabold text-[#10233d]"
        >
          إطفاء
        </button>
      </div>
    </div>
  );
}
