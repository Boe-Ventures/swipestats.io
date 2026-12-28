import Image from "next/image";
import { cn } from "@/components/ui/lib/utils";

interface ImageGridProps {
  images: {
    src: string;
    alt: string;
  }[];
}

/** App screenshots on a grey stage, captioned with their alt text. */
export function ImageGrid({ images }: ImageGridProps) {
  const cols =
    images.length <= 1
      ? "max-w-[260px] grid-cols-1"
      : images.length === 2
        ? "max-w-[520px] grid-cols-2"
        : "max-w-[640px] grid-cols-2 sm:grid-cols-3";
  return (
    <figure className="bg-muted m-0 rounded-3xl p-6">
      <div className={cn("mx-auto grid gap-5", cols)}>
        {images.map((img, i) => (
          <div key={i} className="flex flex-col gap-2.5">
            <Image
              src={img.src}
              alt={img.alt}
              width={300}
              height={600}
              className="h-auto w-full rounded-2xl shadow-[0_10px_28px_oklch(0.2_0.02_286/0.14)]"
            />
            <span className="text-muted-foreground text-[13px] leading-[1.4]">
              {img.alt}
            </span>
          </div>
        ))}
      </div>
    </figure>
  );
}
