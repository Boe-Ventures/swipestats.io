import Image from "next/image";
import { ImageIcon, Plus } from "lucide-react";

import { cn } from "@/components/ui/lib/utils";
import type { RouterOutputs } from "@/domain/react";
import { cropStyle } from "@/lib/photo-crop";
import { getProviderConfig } from "@/app/app/profile-compare/[id]/provider-config";

type Comparison = RouterOutputs["profileCompare"]["list"][number];

const TILES = 4;

/**
 * A comparison's cover: each profile's lead photo as a same-size portrait
 * tile. Profiles past the fourth fold into a "+N" on the last tile; a
 * comparison with room left ends in an "Add a profile" tile.
 */
export function ComparisonCover({
  comparison,
  className,
}: {
  comparison: Comparison;
  className?: string;
}) {
  const columns = comparison.columns;
  const shown = columns.slice(0, TILES);
  const hidden = columns.length - shown.length;

  return (
    <div className={cn("grid grid-cols-4 gap-1.5", className)}>
      {shown.map((column, index) => {
        const first = column.content[0];
        const photo = first?.attachment?.url;
        const more = hidden > 0 && index === TILES - 1 ? hidden : 0;
        return (
          <span
            key={column.id}
            className="bg-muted relative grid aspect-[4/5] min-w-0 place-items-center overflow-hidden rounded-lg"
          >
            {photo ? (
              <Image
                src={photo}
                alt=""
                fill
                sizes="(min-width: 1024px) 180px, 25vw"
                className="object-cover object-[center_30%]"
                style={cropStyle(first?.crop)}
              />
            ) : (
              <span className="text-muted-foreground flex flex-col items-center gap-1.5 px-2 text-center text-xs">
                <ImageIcon className="size-4" />
                {getProviderConfig(column.dataProvider).name}
              </span>
            )}
            {more > 0 ? (
              <span className="absolute inset-0 grid place-items-center bg-black/45 text-lg font-semibold text-white">
                +{more}
              </span>
            ) : null}
          </span>
        );
      })}
      {columns.length < TILES ? (
        <span className="border-border text-muted-foreground grid aspect-[4/5] place-items-center rounded-lg border border-dashed text-xs">
          <span className="flex flex-col items-center gap-1.5 px-2 text-center">
            <Plus className="size-4" />
            Add a profile
          </span>
        </span>
      ) : null}
    </div>
  );
}
