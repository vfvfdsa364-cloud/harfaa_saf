import { ChevronDown } from "lucide-react";
import { useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";

export function CollapsibleSection({
  title,
  icon,
  badge,
  defaultOpen = false,
  children,
}: {
  title: string;
  icon?: ReactNode;
  badge?: ReactNode;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-line shadow-xs transition-all">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="flex w-full items-center justify-between gap-3 p-4 text-start font-bold text-[#10233d] hover:bg-sand/30"
      >
        <span className="flex items-center gap-2.5 min-w-0">
          {icon}
          <span className="truncate">{title}</span>
          {badge}
        </span>
        <ChevronDown className={cn("size-5 shrink-0 text-stone transition-transform duration-200", open && "rotate-180")} />
      </button>
      {open && <div className="border-t border-line/60 p-4 pt-3">{children}</div>}
    </div>
  );
}
