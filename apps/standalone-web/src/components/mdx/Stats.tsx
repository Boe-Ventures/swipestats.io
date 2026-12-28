import { cn } from "@/components/ui/lib/utils";

interface Stat {
  label: string;
  value: string;
  change?: string;
}

interface StatsProps {
  stats: Stat[];
  title?: string;
}

/** Big numbers with a bar for scale; the first one is the highlight. */
export function Stats({ stats, title }: StatsProps) {
  return (
    <figure className="m-0 flex flex-col gap-[18px]">
      {title && <p className="ss-label">{title}</p>}
      <div className="grid gap-7 sm:grid-cols-3">
        {stats.map((stat, i) => {
          const pct = Number.parseFloat(stat.value);
          const hasBar = stat.value.trim().endsWith("%") && !Number.isNaN(pct);
          return (
            <div key={i} className="flex flex-col gap-2.5">
              <span
                className={cn("ss-num text-[52px]", i === 0 && "text-primary")}
              >
                {stat.value}
              </span>
              {hasBar && (
                <div className="bg-muted h-1.5 rounded-full">
                  <div
                    className={cn(
                      "h-1.5 rounded-full",
                      i === 0 ? "bg-primary" : "bg-foreground",
                    )}
                    style={{ width: `${Math.min(pct, 100)}%` }}
                  />
                </div>
              )}
              <span className="text-[15px] leading-[1.4] font-[550]">
                {stat.label}
              </span>
              {stat.change && (
                <span className="ss-mono text-muted-foreground text-xs">
                  {stat.change}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </figure>
  );
}
