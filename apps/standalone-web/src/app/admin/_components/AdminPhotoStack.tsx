import Link from "next/link";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import type { AdminPhoto } from "@/server/services/swipe-rank/admin-photos";

/**
 * A profile's photos, sharp, linked to the inspector. A photo whose link has
 * died shows its blurred copy when there is one.
 */
export function AdminPhotoStack({
  photos,
  tinderId,
}: {
  photos: AdminPhoto[];
  tinderId: string;
}) {
  const shown = photos.length > 0 ? photos : [null];
  return (
    <div className="flex shrink-0 -space-x-2">
      {shown.map((photo, index) => (
        <Link
          key={index}
          href={`/admin/insights/tinder/${tinderId}`}
          target="_blank"
          aria-label={`Open profile inspector${photo ? ` from photo ${index + 1}` : ""}`}
        >
          <Avatar className="dark:bg-muted size-16 rounded-lg border-2 border-white bg-gray-100 shadow-sm">
            {photo?.url && (
              <AvatarImage
                src={photo.url}
                alt=""
                className="rounded-md object-cover"
              />
            )}
            <AvatarFallback className="overflow-hidden rounded-md text-center font-mono text-[10px]">
              {photo?.blurredUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={photo.blurredUrl}
                  alt=""
                  className="size-full object-cover"
                />
              ) : photo ? (
                "Dead link"
              ) : (
                "No photo"
              )}
            </AvatarFallback>
          </Avatar>
        </Link>
      ))}
    </div>
  );
}
