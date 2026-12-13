import { createFileRoute } from "@tanstack/react-router";
import { HarfaaRadioDesk } from "@/components/harfaa-radio-desk";
import { HARFAA_RADIO_ENABLED } from "@/lib/harfaa-radio/flag";

export const Route = createFileRoute("/radio")({
  component: RadioPage,
  head: () => ({
    meta: [
      { title: "إذاعة حرفة" },
      { name: "description", content: "إذاعة حرفة للاختبار الداخلي: قرآن موثّق المصدر، وقنوات بانتظار الاعتماد." },
      { name: "robots", content: HARFAA_RADIO_ENABLED ? "noindex, nofollow" : "noindex, nofollow" },
    ],
  }),
});

function RadioPage() {
  return <HarfaaRadioDesk />;
}
