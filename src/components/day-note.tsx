import { Link, useRouterState } from "@tanstack/react-router";
import { Trash2, X } from "lucide-react";
import { useEffect, useState } from "react";
import {
  classifyAdminNoticeTone,
  dailyGuideId,
  dismissLocalNotice,
  isLocalNoticeDismissed,
  isPingKept,
  markPingKept,
  type AdminNoticeTone,
} from "@/lib/admin-notice-tone";
import { markSrc, useBrand } from "@/lib/brand";
import { claimDailyGuide, type Guide } from "@/lib/guides";
import { deleteNotice, listNotices } from "@/lib/notices";
import { captainDeviceKey, deviceKey } from "@/lib/device-key";
import { showJobNotice } from "@/lib/wake-push";
import { useApp } from "@/lib/store";

type LiveNotice = {
  id: string;
  title: string;
  body: string;
  tone: AdminNoticeTone;
};

export function AdminPing() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const role = useApp((s) => s.role);
  const captainPhone = useApp((s) => s.captain?.phone ?? "");
  const customerPhone = useApp((s) => s.phone ?? "");
  const captainMode = role === "captain";
  const phone = (captainMode ? captainPhone : customerPhone).replace(/\s/g, "");
  const brand = useBrand();
  const [note, setNote] = useState<LiveNotice | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!/^07\d{9}$/.test(phone) || path.startsWith("/owner")) {
      setNote(null);
      return;
    }
    let stop = false;
    let timer = 0;

    async function resolveKey() {
      return captainMode
        ? captainDeviceKey(phone).catch(() => deviceKey("captain"))
        : deviceKey("customer");
    }

    const load = () => {
      void resolveKey()
        .then((key) => listNotices({ data: { phone, deviceKey: key } }))
        .then((rows) => {
          if (stop || !rows[0]) return;
          const top = rows[0];
          const tone = classifyAdminNoticeTone(top);
          if (isPingKept(top.id)) return;
          const seenKey = `harfaa-notice-seen:${phone}`;
          const seen = typeof localStorage !== "undefined" ? localStorage.getItem(seenKey) || "" : "";
          const stamp = `${top.id}:${top.at}`;
          setNote({ id: top.id, title: top.title, body: top.body, tone });
          if (stamp !== seen) {
            try {
              localStorage.setItem(seenKey, stamp);
            } catch {
              /* ignore storage failure */
            }
            void showJobNotice(top.title, top.body, "harfaa-mail", {
              url: "/settings#admin-mail",
              actionTitle: "فتح رسائل الإدارة",
              requireInteraction: tone === "deficiency",
            }).catch(() => undefined);
          }
          if (tone === "ok") {
            window.clearTimeout(timer);
            timer = window.setTimeout(() => {
              markPingKept(top.id);
              setNote((cur) => (cur?.id === top.id ? null : cur));
            }, 12_000);
          }
        })
        .catch(() => undefined);
    };

    load();
    const poll = window.setInterval(load, 15_000);
    const onPush = () => load();
    window.addEventListener("harfaa-push", onPush);
    return () => {
      stop = true;
      window.clearInterval(poll);
      window.clearTimeout(timer);
      window.removeEventListener("harfaa-push", onPush);
    };
  }, [phone, captainMode, path]);

  if (!note || path.startsWith("/settings") || path.startsWith("/owner")) return null;

  const isRed = note.tone === "deficiency";

  async function removeNoticeNow() {
    if (!note || deleting) return;
    setDeleting(true);
    try {
      const key = captainMode
        ? await captainDeviceKey(phone).catch(() => deviceKey("captain"))
        : deviceKey("customer");
      await deleteNotice({ data: { phone, deviceKey: key, id: note.id } });
      setNote(null);
    } catch {
      /* يتركها المستخدم أو يعيد المحاولة لاحقاً */
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div
      role="status"
      className={
        isRed
          ? "mb-3 rounded-2xl bg-[#9f1d1d] px-4 py-3 text-white shadow-lg ring-1 ring-white/25"
          : "mb-3 rounded-2xl bg-[#123a66] px-4 py-3 text-white shadow-lg ring-1 ring-white/20"
      }
    >
      <div className="flex items-start gap-3">
        <img
          src={markSrc(captainMode, brand)}
          alt="شعار حرفة"
          width={36}
          height={36}
          className="size-9 shrink-0 rounded-xl bg-white/15 object-cover ring-1 ring-[#f0c014]/75"
        />
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-bold text-white/80">
            رسائل الإدارة · من حرفة{isRed ? " · نقص في الحساب" : ""}
          </p>
          <p className="mt-0.5 font-bold">{note.title}</p>
          <p className="mt-1 text-sm leading-6 text-white/95">{note.body}</p>
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <Link
              to="/settings"
              hash="admin-mail"
              onClick={() => {
                markPingKept(note.id);
                setNote(null);
              }}
              className="inline-flex h-8 items-center rounded-xl bg-white/20 px-3 text-xs font-bold text-white"
            >
              فتح الرسائل
            </Link>
            <button
              type="button"
              onClick={() => {
                markPingKept(note.id);
                setNote(null);
              }}
              className="inline-flex h-8 items-center gap-1 rounded-xl bg-black/20 px-3 text-xs font-bold text-white"
            >
              <X className="size-3.5" />
              إبقاء الرسالة
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={() => void removeNoticeNow()}
              className="inline-flex h-8 items-center gap-1 rounded-xl bg-white px-3 text-xs font-bold text-[#10233d] disabled:opacity-60"
            >
              <Trash2 className="size-3.5" />
              {deleting ? "جارٍ المسح..." : "مسح"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function DayNote({ role }: { role: "captain" | "customer" }) {
  const trialOpen = useApp((s) => s.trialOpen);
  const brand = useBrand();
  const [guide, setGuide] = useState<(Guide & { id: string }) | null>(null);

  useEffect(() => {
    if (trialOpen === false) return;
    const id = dailyGuideId(role);
    if (isLocalNoticeDismissed(id)) return;
    const next = claimDailyGuide(role);
    if (!next) return;
    setGuide({ ...next, id });
    const timer = window.setTimeout(() => setGuide(null), 5000);
    return () => window.clearTimeout(timer);
  }, [role, trialOpen]);

  if (!guide) return null;
  const captainMode = role === "captain";
  return (
    <div role="status" className="mb-3 rounded-2xl bg-[#123a66] px-4 py-3 text-white shadow-lg ring-1 ring-white/20">
      <div className="flex items-start gap-3">
        <img
          src={markSrc(captainMode, brand)}
          alt="شعار حرفة"
          width={36}
          height={36}
          className="size-9 shrink-0 rounded-xl bg-white/15 object-cover ring-1 ring-[#f0c014]/75"
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[11px] font-bold text-white/80">رسائل الإدارة · من حرفة</p>
              <p className="mt-0.5 font-bold">{guide.title}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                dismissLocalNotice(guide.id);
                setGuide(null);
              }}
              className="inline-flex h-7 shrink-0 items-center gap-1 rounded-lg bg-black/20 px-2.5 text-[11px] font-bold text-white"
            >
              <Trash2 className="size-3" />
              مسح
            </button>
          </div>
          <p className="mt-1 text-sm leading-6 text-white/95">{guide.body}</p>
        </div>
      </div>
    </div>
  );
}
