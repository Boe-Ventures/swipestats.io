import { cn } from "@/components/ui/lib/utils";

/**
 * A profile photo, always shown with faces blurred. Uses the face-blurred copy
 * when there is one; otherwise blurs the whole original in the browser so no
 * face is ever shown sharp.
 */
export function BlurredPhoto({
  url,
  blurredUrl,
  alt = "",
  className,
  imgClassName,
  onError,
}: {
  /** The original; only the profile's owner receives it. */
  url: string | null;
  blurredUrl?: string | null;
  alt?: string;
  className?: string;
  imgClassName?: string;
  onError?: () => void;
}) {
  const faceBlurred = !!blurredUrl;
  return (
    <span className={cn("relative block overflow-hidden", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element -- user photos from third-party CDNs */}
      <img
        src={blurredUrl ?? url ?? undefined}
        alt={alt}
        loading="lazy"
        onError={onError}
        className={cn(
          "block h-full w-full object-cover",
          !faceBlurred && "scale-110 blur-md",
          imgClassName,
        )}
      />
    </span>
  );
}
