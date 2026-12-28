import Image from "next/image";

import { cn } from "@/components/ui/lib/utils";
import type { ProviderConfig } from "./provider-config";

interface ProviderIconChipProps {
  config: ProviderConfig;
  className?: string;
  /** When true, ring the chip in green to signal the column is marked done. */
  done?: boolean;
  /** When true, the app's name is already beside the chip. */
  decorative?: boolean;
}

/**
 * The small rounded brand chip shown next to a column's name.
 *
 * - Providers with a logo (`iconImage`) render it full-bleed, with a hairline
 *   so light tiles hold their shape on white and dark tiles on black.
 * - Everyone else gets a generic glyph drawn white on the brand color.
 */
export function ProviderIconChip({
  config,
  className,
  done,
  decorative,
}: ProviderIconChipProps) {
  const Icon = config.icon;
  const doneRing = done
    ? "ring-2 ring-green-500 ring-offset-1 ring-offset-background"
    : undefined;

  if (config.iconImage) {
    return (
      <span
        className={cn(
          "relative h-8 w-8 shrink-0 overflow-hidden rounded-lg shadow-sm after:absolute after:inset-0 after:rounded-[inherit] after:ring-1 after:ring-black/10 after:ring-inset dark:after:ring-white/15",
          doneRing,
          className,
        )}
      >
        <Image
          src={config.iconImage}
          alt={decorative ? "" : `${config.name} logo`}
          fill
          sizes="64px"
          className="object-cover"
        />
      </span>
    );
  }

  return (
    <span
      className={cn(
        "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white shadow-sm",
        doneRing,
        className,
      )}
      style={{ backgroundColor: config.brandColor }}
    >
      <Icon className="size-1/2" />
    </span>
  );
}
