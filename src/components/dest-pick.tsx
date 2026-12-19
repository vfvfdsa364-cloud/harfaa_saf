import { useMemo, useState } from "react";
import { cityById } from "@/data/catalog";
import { norm } from "@/lib/format";
import { placesForCity, type IraqPlace } from "@/lib/passenger-fare";

export function DestPick({
  cityId,
  selectedId,
  onSelect,
  later,
  onLater,
}: {
  cityId: string;
  selectedId: string;
  onSelect: (place: IraqPlace) => void;
  later?: boolean;
  onLater?: (value: boolean) => void;
}) {
  const [q, setQ] = useState("");
  const places = useMemo(() => placesForCity(cityId, cityById(cityId)?.areas), [cityId]);
  const shown = useMemo(() => {
    const query = norm(q);
    const list = query ? places.filter((place) => norm(place.name).includes(query)) : places;
    return list.slice(0, 8);
  }, [places, q]);

  return (
    <div className="grid gap-2 rounded-2xl bg-[#f4f8fc] p-3 text-start text-[#10233d] ring-1 ring-[#8eb4d4]">
      <p className="text-xs font-bold">الوجهة النهائية، وليست موقع الاستلام</p>
      {onLater && (
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => onLater(false)} className={!later ? "h-10 rounded-xl bg-[#146c36] text-xs font-bold text-white" : "h-10 rounded-xl bg-white text-xs font-bold ring-1 ring-[#8eb4d4]"}>
            أحددها الآن
          </button>
          <button type="button" onClick={() => onLater(true)} className={later ? "h-10 rounded-xl bg-[#123a66] text-xs font-bold text-white" : "h-10 rounded-xl bg-white text-xs font-bold ring-1 ring-[#8eb4d4]"}>
            بعد الركوب
          </button>
        </div>
      )}
      {later ? (
        <p className="text-xs font-bold leading-5 text-[#123a66]">يصل التكسي إلى موقع الاستلام. الوجهة والكروة تُرسلان بعد الركوب، ولا يُفتح مسار إلى مكان آخر.</p>
      ) : (
        <>
          <input
            value={q}
            onChange={(event) => setQ(event.target.value)}
            placeholder="ابحث عن حي أو معلم"
            className="h-10 rounded-xl bg-white px-3 text-sm outline-none ring-1 ring-[#8eb4d4]"
          />
          <div className="flex flex-wrap gap-1.5">
            {shown.map((place) => (
              <button
                key={place.id}
                type="button"
                onClick={() => onSelect(place)}
                className={selectedId === place.id ? "h-8 rounded-lg bg-[#123a66] px-2 text-xs font-bold text-white" : "h-8 rounded-lg bg-white px-2 text-xs font-bold ring-1 ring-[#8eb4d4]"}
              >
                {place.name}
              </button>
            ))}
          </div>
          {selectedId ? null : <p className="text-[11px] font-bold text-[#9f1d1d]">اختر الوجهة من القائمة. الدبوس موقع استلام فقط.</p>}
        </>
      )}
    </div>
  );
}
