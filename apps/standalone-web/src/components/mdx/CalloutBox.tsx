import type React from "react";
import { AlertCircle, AlertTriangle, CheckCircle, Info } from "lucide-react";
import { cn } from "@/components/ui/lib/utils";

interface CalloutBoxProps {
  type: "info" | "success" | "warning" | "error";
  children: React.ReactNode;
}

/** One white card per callout; the type shows only in the icon tile. */
const typeConfig = {
  info: {
    icon: Info,
    tile: "bg-violet-50 text-violet-600 dark:bg-violet-950/50 dark:text-violet-300",
  },
  success: {
    icon: CheckCircle,
    tile: "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-300",
  },
  warning: {
    icon: AlertTriangle,
    tile: "bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-300",
  },
  error: {
    icon: AlertCircle,
    tile: "bg-rose-50 text-rose-600 dark:bg-rose-950/50 dark:text-rose-300",
  },
};

export function CalloutBox({ type, children }: CalloutBoxProps) {
  const config = typeConfig[type];
  const Icon = config.icon;

  return (
    <div className="border-border bg-background grid grid-cols-[32px_minmax(0,1fr)] gap-3.5 rounded-2xl border px-5 py-[18px]">
      <span
        className={cn(
          "grid size-8 place-items-center rounded-[10px]",
          config.tile,
        )}
      >
        <Icon className="size-4" aria-hidden />
      </span>
      <div className="flex min-w-0 flex-col gap-1.5 [&_li]:text-base [&_li]:leading-[1.6] [&_p]:text-base [&_p]:leading-[1.6] [&_ul]:gap-0.5 [&_ul]:pl-[18px]">
        {children}
      </div>
    </div>
  );
}
