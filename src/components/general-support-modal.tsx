import { useEffect, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Bot, HelpCircle, MessageCircle, Send, ShieldAlert, Trash2, X } from "lucide-react";
import { AppMark, markSrc, useBrand } from "@/lib/brand";
import { askSavio, getSavioConfig } from "@/lib/savio";
import { DEFAULT_DISCLAIMER } from "@/lib/savio-data";
import { useApp } from "@/lib/store";
import { sendMySupportMessage } from "@/lib/profile-support";
import { deviceKey, captainDeviceKey } from "@/lib/device-key";
import { toIraqiPhone } from "@/lib/phone";
import { cn } from "@/lib/cn";

type Message = {
  id: string;
  sender: "savio" | "user";
  text: string;
  at: number;
};

export function GeneralSupportModal({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const role = useApp((s) => s.role);
  const customerPhone = useApp((s) => s.phone);
  const captainPhone = useApp((s) => s.captain?.phone);
  const currentPhone = (role === "captain" ? captainPhone : customerPhone) ?? "";
  const captainMode = role === "captain";
  const brand = useBrand();

  const [tab, setTab] = useState<"savio" | "message" | "disclaimer">("savio");
  const [disclaimer, setDisclaimer] = useState(DEFAULT_DISCLAIMER);
  const [messages, setMessages] = useState<Message[]>([
    {
      id: "welcome",
      sender: "savio",
      text: "مرحباً بك، أنا سافيو، مساعدك الذكي في حرفة. كيف يمكنني مساعدتك اليوم؟ أو يمكنك إرسال رسالة خاصة إلى الإدارة من تبويب (رسالة للإدارة).",
      at: Date.now(),
    },
  ]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [errorBanner, setErrorBanner] = useState("");

  const [privateBody, setPrivateBody] = useState("");
  const [privatePhone, setPrivatePhone] = useState(currentPhone);
  const [privateBusy, setPrivateBusy] = useState(false);
  const [privateNotice, setPrivateNotice] = useState("");

  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (currentPhone && !privatePhone) {
      setPrivatePhone(currentPhone);
    }
  }, [currentPhone, privatePhone]);

  useEffect(() => {
    void getSavioConfig({})
      .then((res) => {
        if (res.disclaimer) setDisclaimer(res.disclaimer);
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (open && tab === "savio") {
      chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [open, messages, tab]);

  async function handleSend() {
    const q = input.trim();
    if (!q || busy) return;
    setInput("");
    setErrorBanner("");
    const userMsg: Message = {
      id: `u-${Date.now()}`,
      sender: "user",
      text: q,
      at: Date.now(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setBusy(true);

    try {
      const res = await askSavio({ data: { query: q, phone: currentPhone } });
      const savioMsg: Message = {
        id: `s-${Date.now()}`,
        sender: "savio",
        text: res.answer || "عذراً، لم أستطع معالجة طلبك.",
        at: Date.now(),
      };
      setMessages((prev) => [...prev, savioMsg]);
    } catch (err) {
      setErrorBanner("نعتذر، خدمة الدعم الذكي غير متاحة مؤقتاً. يمكنك المحاولة لاحقاً.");
      const failMsg: Message = {
        id: `f-${Date.now()}`,
        sender: "savio",
        text: "نعتذر، خدمة الدعم الذكي غير متاحة مؤقتاً. يمكنك المحاولة لاحقاً.",
        at: Date.now(),
      };
      setMessages((prev) => [...prev, failMsg]);
    } finally {
      setBusy(false);
    }
  }

  async function handleSendPrivateMessage() {
    const cleanPhone = toIraqiPhone(privatePhone || currentPhone);
    const body = privateBody.trim();
    if (!cleanPhone || body.length < 2) {
      setPrivateNotice("أدخل رقم هاتف عراقي صالح واكتب رسالتك لفريق الإدارة.");
      return;
    }
    setPrivateBusy(true);
    setPrivateNotice("");
    try {
      const key = captainMode
        ? await captainDeviceKey(cleanPhone).catch(() => deviceKey("captain"))
        : deviceKey("customer");
      const name = captainMode ? (useApp.getState().captain?.name || "كابتن حرفة") : (useApp.getState().customerName || "زبون حرفة");
      await sendMySupportMessage({
        data: {
          phone: cleanPhone,
          role: captainMode ? "captain" : "customer",
          senderName: name,
          body,
          deviceKey: key,
        },
      });
      setPrivateNotice("تم إرسال رسالتك الخاصة إلى إدارة فريق حرفة بنجاح. سيتم مراجعتها ومعالجتها في أقرب وقت.");
      setPrivateBody("");
    } catch (err) {
      setPrivateNotice(err instanceof Error ? err.message : "تعذر إرسال الرسالة. تأكد من صحة رقم الهاتف.");
    } finally {
      setPrivateBusy(false);
    }
  }

  function handleResetChat() {
    setMessages([
      {
        id: "welcome",
        sender: "savio",
        text: "مرحباً بك، أنا سافيو، مساعدك الذكي في حرفة. كيف يمكنني مساعدتك اليوم؟",
        at: Date.now(),
      },
    ]);
    setErrorBanner("");
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="harfaa-backdrop-in fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px]" />
        <Dialog.Content className="harfaa-sheet-in sheet-max fixed inset-x-0 bottom-0 z-50 flex max-h-[92dvh] flex-col overflow-hidden rounded-t-[2.5rem] bg-paper p-5 text-ink shadow-2xl sm:inset-x-auto sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:w-full sm:max-w-lg sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-3xl">
          <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-line sm:hidden" />
          
          <div className="flex items-center justify-between gap-3 border-b border-line/50 pb-3">
            <div className="flex items-center gap-2.5">
              <img
                src={markSrc(captainMode, brand)}
                alt="شعار حرفة"
                width={36}
                height={36}
                className="size-9 shrink-0 rounded-xl object-cover ring-2 ring-[#f0c014]"
              />
              <div>
                <Dialog.Title className="text-base font-bold text-ink">الدعم العام وسافيو</Dialog.Title>
                <Dialog.Description className="text-xs text-stone">منصة الدعم والمساعدة الذكية في حرفة</Dialog.Description>
              </div>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="إغلاق"
                className="grid size-9 place-items-center rounded-full bg-sand text-ink ring-1 ring-line hover:bg-line/20"
              >
                <X className="size-4" />
              </button>
            </Dialog.Close>
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => setTab("savio")}
              className={cn(
                "flex h-11 items-center justify-center gap-1.5 rounded-2xl text-xs font-bold transition-all",
                tab === "savio"
                  ? "bg-[#123a66] text-white shadow-md ring-2 ring-[#f0c014]"
                  : "bg-sand text-ink ring-1 ring-line hover:bg-line/20"
              )}
            >
              <Bot className="size-4 text-[#f0c014]" />
              سافيو
            </button>
            <button
              type="button"
              onClick={() => setTab("message")}
              className={cn(
                "flex h-11 items-center justify-center gap-1.5 rounded-2xl text-xs font-bold transition-all",
                tab === "message"
                  ? "bg-[#123a66] text-white shadow-md ring-2 ring-[#f0c014]"
                  : "bg-sand text-ink ring-1 ring-line hover:bg-line/20"
              )}
            >
              <MessageCircle className="size-4 text-[#f0c014]" />
              رسالة للإدارة
            </button>
            <button
              type="button"
              onClick={() => setTab("disclaimer")}
              className={cn(
                "flex h-11 items-center justify-center gap-1.5 rounded-2xl text-xs font-bold transition-all",
                tab === "disclaimer"
                  ? "bg-[#123a66] text-white shadow-md ring-2 ring-[#f0c014]"
                  : "bg-sand text-ink ring-1 ring-line hover:bg-line/20"
              )}
            >
              <ShieldAlert className="size-4 text-[#f0c014]" />
              إخلاء المسؤولية
            </button>
          </div>

          <div className="mt-3 flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl bg-sand/40 p-3 ring-1 ring-line/60">
            {tab === "savio" ? (
              <div className="flex min-h-0 flex-1 flex-col">
                <div className="mb-2 flex items-center justify-between border-b border-line/40 pb-2 text-[11px] text-stone">
                  <span className="flex items-center gap-1.5 font-semibold text-[#123a66]">
                    <span className="size-2 rounded-full bg-[#146c36] animate-pulse" />
                    المساعد الذكي نشط وجاهز للرد
                  </span>
                  <button
                    type="button"
                    onClick={handleResetChat}
                    className="flex items-center gap-1 font-semibold text-[#c62828] hover:underline"
                  >
                    <Trash2 className="size-3" />
                    إنهاء المحادثة
                  </button>
                </div>

                {errorBanner && (
                  <div className="mb-2 rounded-xl bg-[#fdeeee] p-2.5 text-xs font-semibold text-[#9f1d1d] ring-1 ring-[#c62828]/30">
                    {errorBanner}
                  </div>
                )}

                <div className="min-h-0 flex-1 overflow-y-auto space-y-3 pe-1">
                  {messages.map((m) => {
                    const isSavio = m.sender === "savio";
                    return (
                      <div
                        key={m.id}
                        className={cn("flex items-start gap-2.5", isSavio ? "flex-row" : "flex-row-reverse")}
                      >
                        {isSavio ? (
                          <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-[#123a66] text-[#f0c014] ring-1 ring-[#f0c014]/55">
                            <Bot className="size-4" />
                          </span>
                        ) : (
                          <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-[#146c36] text-white">
                            أنت
                          </span>
                        )}
                        <div
                          className={cn(
                            "max-w-[82%] rounded-2xl px-3.5 py-2.5 text-xs leading-6 shadow-xs",
                            isSavio
                              ? "bg-paper text-ink ring-1 ring-line rounded-ss-none"
                              : "bg-[#123a66] text-white rounded-se-none"
                          )}
                        >
                          <p className="whitespace-pre-wrap">{m.text}</p>
                        </div>
                      </div>
                    );
                  })}
                  {busy && (
                    <div className="flex items-center gap-2 text-xs text-stone">
                      <span className="size-2 animate-bounce rounded-full bg-[#123a66]" />
                      <span className="size-2 animate-bounce rounded-full bg-[#123a66] [animation-delay:0.2s]" />
                      <span className="size-2 animate-bounce rounded-full bg-[#123a66] [animation-delay:0.4s]" />
                      <span>سافيو يكتب الإجابة...</span>
                    </div>
                  )}
                  <div ref={chatEndRef} />
                </div>

                <div className="mt-3 flex items-center gap-2 pt-2 border-t border-line/50">
                  <input
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        void handleSend();
                      }
                    }}
                    placeholder="اكتب سؤالك لسافيو هنا..."
                    className="h-11 flex-1 rounded-xl bg-paper px-3 text-xs text-ink outline-none ring-1 ring-line focus:ring-2 focus:ring-[#123a66]"
                  />
                  <button
                    type="button"
                    disabled={busy || !input.trim()}
                    onClick={() => void handleSend()}
                    className="flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#123a66] px-4 text-xs font-bold text-white shadow-md disabled:opacity-50"
                  >
                    <span>إرسال</span>
                    <Send className="size-3.5" />
                  </button>
                </div>
              </div>
            ) : tab === "message" ? (
              <div className="min-h-0 flex-1 overflow-y-auto space-y-3 p-1 text-xs">
                <div className="rounded-2xl bg-paper p-4 ring-1 ring-line space-y-3">
                  <h3 className="text-sm font-bold text-ink flex items-center gap-2">
                    <MessageCircle className="size-4 text-[#123a66]" />
                    إرسال رسالة خاصة إلى إدارة فريق حرفة
                  </h3>
                  <p className="text-xs leading-5 text-stone">
                    إذا واجهتك مشكلة خاصة لا تستطيع حلها عبر المساعد الذكي، أو كنت بحاجة لمساعدة إدارية خاصة، يمكنك إرسال رسالة مباشرة إلى لوحة فريق حرفة وسيقوم الفريق بمراجعتها والرد عليك.
                  </p>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-ink">رقم الهاتف (العراقي)</label>
                    <input
                      value={privatePhone}
                      onChange={(e) => setPrivatePhone(e.target.value.replace(/\D/g, "").slice(0, 11))}
                      placeholder="07xxxxxxxx"
                      dir="ltr"
                      className="h-11 w-full rounded-xl bg-sand/50 px-3 text-xs text-ink outline-none ring-1 ring-line focus:ring-2 focus:ring-[#123a66]"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-ink">نص الرسالة أو تفاصيل المشكلة</label>
                    <textarea
                      value={privateBody}
                      onChange={(e) => setPrivateBody(e.target.value.slice(0, 800))}
                      rows={5}
                      placeholder="اكتب رسالتك لفريق الإدارة هنا..."
                      className="w-full rounded-xl bg-sand/50 p-3 text-xs leading-6 text-ink outline-none ring-1 ring-line focus:ring-2 focus:ring-[#123a66]"
                    />
                  </div>

                  {privateNotice && (
                    <p className={cn("rounded-xl p-2.5 text-xs font-bold", privateNotice.includes("تم") ? "bg-[#e8f7ee] text-[#146c36]" : "bg-[#fdeeee] text-[#9f1d1d]")}>
                      {privateNotice}
                    </p>
                  )}

                  <button
                    type="button"
                    disabled={privateBusy || privateBody.trim().length < 2}
                    onClick={() => void handleSendPrivateMessage()}
                    className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#123a66] text-xs font-bold text-white shadow-md disabled:opacity-50"
                  >
                    <Send className="size-3.5" />
                    <span>{privateBusy ? "جارٍ الإرسال..." : "إرسال الرسالة الخاصة إلى الإدارة"}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="min-h-0 flex-1 overflow-y-auto space-y-3 p-1 text-xs leading-6 text-stone">
                <div className="rounded-2xl bg-paper p-4 ring-1 ring-line">
                  <h3 className="mb-2 text-sm font-bold text-ink flex items-center gap-2">
                    <ShieldAlert className="size-4 text-[#c62828]" />
                    إخلاء المسؤولية الرسمي لتطبيق حرفة
                  </h3>
                  <p className="whitespace-pre-wrap leading-7 text-ink">{disclaimer}</p>
                </div>
              </div>
            )}
          </div>

          <div className="mt-3 flex items-center justify-between gap-3">
            <span className="text-[11px] text-stone">منصة حرفة الرسمية · حماية تامة وعزل آمني</span>
            <Dialog.Close asChild>
              <button
                type="button"
                className="h-10 rounded-xl bg-[#123a66] px-5 text-xs font-bold text-white"
              >
                العودة للصفحة الرئيسية
              </button>
            </Dialog.Close>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
