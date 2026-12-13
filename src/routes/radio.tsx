import { createFileRoute } from "@tanstack/react-router";
import { HarfaaRadioStudio } from "@/components/harfaa-radio-studio";
import { Shell } from "@/components/shell";
import { HARFAA_RADIO_ENABLED } from "@/lib/harfaa-radio/flag";

export const Route = createFileRoute("/radio")({
  component: RadioPage,
  head: () => ({
    meta: [
      { title: "الراديو" },
      { name: "description", content: "راديو حرفة الحي. المكتبة الصوتية أُزيلت." },
      { name: "robots", content: HARFAA_RADIO_ENABLED ? "noindex, nofollow" : "noindex, nofollow" },
    ],
  }),
});

function RadioPage() {
  return (
    <Shell>
      <HarfaaRadioStudio />
    </Shell>
  );
}

