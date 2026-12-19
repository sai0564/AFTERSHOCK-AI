import {
  ChartNoAxesCombined,
  Database,
  ScanSearch,
  ShieldCheck,
} from "lucide-react";
import type { SpecialistName } from "@/lib/types";

interface Props {
  id: SpecialistName;
  size?: "sm" | "md";
}

const STYLE_MAP: Record<SpecialistName, { border: string; bg: string; text: string }> = {
  investigator: {
    border: "border-[#4a9eff]/30",
    bg: "bg-[#4a9eff]/8",
    text: "text-[#8ec2ff]",
  },
  memory: {
    border: "border-[#7da6d8]/30",
    bg: "bg-[#7da6d8]/8",
    text: "text-[#b4cef0]",
  },
  recovery: {
    border: "border-[#e5a00d]/30",
    bg: "bg-[#e5a00d]/8",
    text: "text-[#f3c75d]",
  },
  learning: {
    border: "border-[#2eb67d]/30",
    bg: "bg-[#2eb67d]/8",
    text: "text-[#6fd9aa]",
  },
};

export function SpecialistIcon({ id, size = "md" }: Props) {
  const tone = STYLE_MAP[id];
  const box = size === "sm" ? "h-8 w-8" : "h-9 w-9";
  const iconCls = size === "sm" ? "h-4 w-4" : "h-[18px] w-[18px]";

  return (
    <span
      aria-hidden="true"
      className={`inline-flex ${box} shrink-0 items-center justify-center rounded-[5px] border ${tone.border} ${tone.bg} ${tone.text}`}
    >
      {id === "investigator" && <ScanSearch className={iconCls} strokeWidth={1.75} />}
      {id === "memory" && <Database className={iconCls} strokeWidth={1.75} />}
      {id === "recovery" && <ShieldCheck className={iconCls} strokeWidth={1.75} />}
      {id === "learning" && <ChartNoAxesCombined className={iconCls} strokeWidth={1.75} />}
    </span>
  );
}
