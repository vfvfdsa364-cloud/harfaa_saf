import { BadgeCheck, Check, Copy } from "lucide-react";
import { useState } from "react";
import type { OfficialIdStatusView } from "@/lib/official-id-guard";

export function useOfficialIdStatus(
  _phoneRaw: string,
  _role: "customer" | "captain" = "customer",
  _enabled = true,
) {
  const [status, setStatus] = useState<OfficialIdStatusView | null>(null);
  return {
    status,
    loading: false,
    refresh: async () => undefined,
    setStatus,
  };
}

export function OfficialIdWarningBanner(_props: {
  status: OfficialIdStatusView | null;
  compact?: boolean;
  onNavigateProfile?: () => void;
}) {
  return null;
}

export function OfficialNationalIdSection({
  harfaaCode = "",
}: {
  phone?: string;
  role?: "customer" | "captain";
  initialNationalId?: string;
  harfaaCode?: string;
  onUpdated?: (next: OfficialIdStatusView) => void;
}) {
  const [copied, setCopied] = useState(false);

  if (!harfaaCode) return null;

  return (
    <section
      id="user-identifier-code"
      className="rounded-[1.5rem] bg-paper p-4 text-ink shadow-sm ring-1 ring-line"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BadgeCheck className="size-5 text-[#146c36]" />
          <div>
            <h3 className="text-sm font-bold text-ink">الرمز التعريفي الخاص بك</h3>
            <p className="text-xs text-stone">
              معرّف فريد لحسابك للقراءة فقط — استخدمه عند التواصل مع فريق الدعم الفني.
            </p>
          </div>
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between gap-2 rounded-2xl bg-[#10233d] px-3.5 py-2.5 text-white">
        <span dir="ltr" className="font-mono text-sm font-extrabold tracking-wider text-[#f0c014]">
          {harfaaCode}
        </span>
        <button
          type="button"
          onClick={() => {
            void navigator.clipboard?.writeText(harfaaCode);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1800);
          }}
          className="harfaa-tap inline-flex h-8 items-center gap-1 rounded-xl bg-white/15 px-2.5 text-xs font-bold text-white"
        >
          {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
          <span>{copied ? "تم النسخ" : "نسخ"}</span>
        </button>
      </div>
    </section>
  );
}
