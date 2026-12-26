import { Select } from "@/components/ui/select";
import type { TimeGranularity } from "@/lib/utils/aggregateUsage";
import { cn } from "@/components/ui/lib/utils";

type GranularitySelectorProps = {
  value: TimeGranularity;
  onChange: (value: TimeGranularity) => void;
  className?: string;
};

export function GranularitySelector({
  value,
  onChange,
  className,
}: GranularitySelectorProps) {
  return (
    <Select
      value={value}
      onValueChange={onChange}
      className={cn("w-[132px] sm:w-[140px]", className)}
      aria-label="Select granularity"
      placeholder="Select granularity"
      options={[
        { value: "daily", label: "Daily" },
        { value: "weekly", label: "Weekly" },
        { value: "monthly", label: "Monthly" },
        { value: "quarterly", label: "Quarterly" },
        { value: "yearly", label: "Yearly" },
      ]}
    />
  );
}
