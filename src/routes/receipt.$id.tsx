import { createFileRoute, Link } from "@tanstack/react-router";
import { Download, Printer } from "lucide-react";
import { useEffect, useState } from "react";
import { Shell } from "@/components/shell";
import { captainDeviceKey, deviceKey } from "@/lib/device-key";
import { iqd } from "@/lib/format";
import { readReceiptProof } from "@/lib/live-jobs";
import { downloadReceipt, methodLabel, receiptFace, receiptRows, receiptWhen } from "@/lib/receipt";
import { useApp, type Payment } from "@/lib/store";

export const Route = createFileRoute("/receipt/$id")({
  component: ReceiptPage,
});

type Proof = {
  customerName: string;
  customerCode: string;
  pickupLat: number | null;
  pickupLng: number | null;
  destLat: number | null;
  destLng: number | null;
};

function finite(value: number | null | undefined) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function firstPoint(...values: Array<number | null | undefined>) {
  for (const value of values) {
    const point = finite(value);
    if (point != null) return point;
  }
  return null;
}

function ReceiptPage() {
  const { id } = Route.useParams();
  const pay = useApp((s) => s.payments.find((item) => item.id === id));
  const job = useApp((s) => (pay?.requestId ? s.captainJobs.find((item) => item.requestId === pay.requestId) : undefined));
  const phone = useApp((s) => s.phone);
  const captain = useApp((s) => s.captain);
  const role = useApp((s) => s.role);
  const [proof, setProof] = useState<Proof | null>(null);

  useEffect(() => {
    const requestId = pay?.requestId;
    if (!requestId) return;
    let stop = false;
    void (async () => {
      const accountPhone = ((role === "captain" ? captain?.phone : phone) || phone || "").replace(/\s/g, "");
      if (!/^07\d{9}$/.test(accountPhone)) return;
      try {
        const key = role === "captain" ? await captainDeviceKey(accountPhone).catch(() => deviceKey("captain")) : await deviceKey("customer");
        const view = await readReceiptProof({ data: { id: requestId, deviceKey: key } });
        if (!stop && view.proof) setProof(view.proof);
      } catch {
        /* يبقى الوصل المحلي إن تعذر جلب الإثبات */
      }
    })();
    return () => {
      stop = true;
    };
  }, [pay?.requestId, role, captain?.phone, phone]);

  if (!pay) {
    return (
      <Shell>
        <p className="text-stone">هذا الإيصال غير موجود على الجهاز.</p>
        <Link to="/" className="mt-3 inline-flex font-semibold text-copper">
          رجوع
        </Link>
      </Shell>
    );
  }

  const shown: Payment = {
    ...pay,
    customerPhone: "",
    customerName: pay.customerName || job?.receiptName || job?.customerName || proof?.customerName || "",
    customerCode: pay.customerCode || job?.customerCode || proof?.customerCode || "",
    pickupLat: firstPoint(pay.pickupLat, job?.pickupLat, job?.lat, proof?.pickupLat),
    pickupLng: firstPoint(pay.pickupLng, job?.pickupLng, job?.lng, proof?.pickupLng),
    destLat: firstPoint(pay.destLat, job?.destSnapLat, job?.destLat, proof?.destLat),
    destLng: firstPoint(pay.destLng, job?.destSnapLng, job?.destLng, proof?.destLng),
    meet: pay.meet ?? job?.meet,
  };
  const face = receiptFace(shown);
  const bar = face.accent === "ride" ? "bg-[#123a66]" : face.accent === "haul" ? "bg-[#10233d]" : face.accent === "deliver" ? "bg-copper" : "bg-[#146c36]";

  return (
    <Shell>
      <div className="no-print mx-auto mb-4 flex max-w-lg gap-2">
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-copper font-semibold text-on-copper"
        >
          <Printer className="size-5" />
          طباعة الوصل
        </button>
        <button
          type="button"
          onClick={() => downloadReceipt(shown)}
          className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-sand font-semibold"
        >
          <Download className="size-5" />
          تنزيل الوصل
        </button>
      </div>
      <article className="receipt mx-auto max-w-lg rounded-3xl bg-paper p-5 ring-1 ring-line">
        <div className={`mb-4 h-2 rounded-full ${bar}`} />
        <p className="text-xs font-semibold tracking-[0.16em] text-copper" dir="ltr">
          حرفة
        </p>
        <h1 className="mt-1 text-2xl font-bold">{face.title}</h1>
        <p className="mt-1 text-sm font-semibold text-ink">{face.system}</p>
        <p className="text-sm text-stone">{receiptWhen(shown.createdAt)}</p>
        <dl className="mt-4 divide-y divide-line">
          {receiptRows(shown).map(([label, value]) => (
            <div key={label} className="flex items-start justify-between gap-4 py-2 text-sm">
              <dt className="text-stone">{label}</dt>
              <dd className="text-end font-semibold" dir="auto">
                {value}
              </dd>
            </div>
          ))}
        </dl>
        <p className="receipt-sum mt-4 text-2xl font-bold">{iqd(shown.amount)}</p>
        <p className="mt-1 text-sm text-stone">
          مدفوع عبر {methodLabel(shown.method)} إلى {shown.makerName}
        </p>
      </article>
    </Shell>
  );
}