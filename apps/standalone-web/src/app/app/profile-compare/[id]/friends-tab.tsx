"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import { Loader2, ThumbsDown, ThumbsUp, Users } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { useDomain, type RouterOutputs } from "@/domain/react";
import { MAX_PROFILE_PHOTOS } from "@/lib/profile-compare/profile-fields";
import { getProviderConfig } from "./provider-config";

type Comparison = RouterOutputs["profileCompare"]["get"];
type Summary = RouterOutputs["profileCompare"]["getVerdictSummary"];
type Photo = Summary["photos"][number];

const crossing = (p: Photo) => p.cut > 0 && p.cut >= p.keep;

/** One line on what friends suggest for a photo, or null. */
function changeLine(p: Photo) {
  const friends = (n: number) => `${n} ${n === 1 ? "friend" : "friends"}`;
  if (crossing(p)) return `Cut, ${friends(p.cut)}`;
  if (p.crops.length > 0) return `Crop, ${friends(p.crops.length)}`;
  if (p.moves.length > 0) {
    const top = Math.min(...p.moves);
    return `Move to ${top}, ${friends(p.moves.length)}`;
  }
  if (p.love > 0 && p.love >= p.good) return `Love it, ${friends(p.love)}`;
  return null;
}

/**
 * The owner's view of what friends said on the share link: every photo,
 * best rated first, with suggested cuts, crops and moves, and the comments.
 */
export function FriendsTab({
  comparison,
  onShare,
}: {
  comparison: Comparison;
  onShare: () => void;
}) {
  const domain = useDomain();
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery(
    domain.profileCompare.getVerdictSummary.queryOptions({
      input: { comparisonId: comparison.id },
    }),
  );

  const addColumn = useMutation(
    domain.profileCompare.addColumn.mutationOptions(),
  );
  const addPhotos = useMutation(
    domain.profileCompare.addPhotosToColumn.mutationOptions(),
  );

  if (isLoading || !data) {
    return (
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <Skeleton key={i} className="aspect-[2/3] rounded-xl" />
        ))}
      </div>
    );
  }

  const rated = data.photos.filter((p) => p.score !== null);
  const order = rated
    .filter((p) => !crossing(p) && (p.score ?? 0) > 0)
    .slice(0, MAX_PROFILE_PHOTOS);
  const rankOf = new Map(data.photos.map((p, i) => [p.attachmentId, i + 1]));
  const versionName = new Map(
    comparison.columns.map((c) => [
      c.id,
      c.title || getProviderConfig(c.dataProvider).name,
    ]),
  );
  const comments = [
    ...data.photos.flatMap((p) =>
      p.comments.map((c) => ({
        ...c,
        ref: `Photo ${rankOf.get(p.attachmentId)}`,
      })),
    ),
    ...data.notes.map((n) => ({
      ...n,
      ref: n.columnId
        ? (versionName.get(n.columnId) ?? "A version")
        : "Everything",
    })),
  ].sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));

  if (data.friends === 0 && comments.length === 0) {
    return (
      <div className="flex flex-col items-center rounded-[18px] border border-dashed py-16 text-center">
        <Users className="text-muted-foreground mb-3 size-7" />
        <p className="font-semibold">No friends have rated yet</p>
        <p className="text-muted-foreground mt-1 max-w-sm text-sm">
          Text friends the link. They rate each photo with one tap, and their
          take shows up here, photo by photo.
        </p>
        <Button className="mt-4" onClick={onShare}>
          Share the link
        </Button>
      </div>
    );
  }

  const makeVersion = async () => {
    const first = comparison.columns[0];
    try {
      const column = await addColumn.mutateAsync({
        comparisonId: comparison.id,
        dataProvider: first?.dataProvider ?? "TINDER",
        title: "Friends' pick",
      });
      await addPhotos.mutateAsync({
        columnId: column.id,
        photos: order.map((p) => ({ attachmentId: p.attachmentId })),
      });
      await queryClient.invalidateQueries({
        queryKey: domain.profileCompare.get.key(),
      });
      toast.success("Added \u201cFriends' pick\u201d as a new version");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Couldn't add the version.",
      );
    }
  };
  const making = addColumn.isPending || addPhotos.isPending;

  return (
    <div className="flex flex-col gap-7 lg:flex-row">
      <div className="min-w-0 flex-1">
        <h2 className="text-[28px] leading-[1.1] font-bold tracking-[-0.03em]">
          What friends said
        </h2>
        {data.friends > 0 ? (
          <p className="text-muted-foreground mt-1 text-sm">
            {data.friends} {data.friends === 1 ? "friend" : "friends"} rated{" "}
            {rated.length} of {data.photos.length} photos
          </p>
        ) : (
          <p className="text-muted-foreground mt-1 text-sm">
            No ratings yet. Friends rate each photo from the link.{" "}
            <button
              type="button"
              onClick={onShare}
              className="text-foreground font-semibold underline-offset-4 hover:underline"
            >
              Share the link
            </button>
          </p>
        )}
        <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
          {data.photos.map((photo, i) => (
            <PhotoResult key={photo.attachmentId} photo={photo} rank={i + 1} />
          ))}
        </div>
      </div>

      <aside className="flex w-full shrink-0 flex-col gap-3.5 lg:w-[320px]">
        {order.length > 0 ? (
          <div className="bg-card rounded-[18px] border p-[18px]">
            <p className="font-semibold">Friends&apos; order</p>
            <p className="text-muted-foreground mt-0.5 text-[13px]">
              The best rated photos, minus the ones friends would cut.
            </p>
            <div className="mt-3 flex gap-1">
              {order.map((p) => (
                <span
                  key={p.attachmentId}
                  className="relative aspect-[2/3] flex-1 overflow-hidden rounded-[7px]"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- owner photos */}
                  <img
                    src={p.url}
                    alt=""
                    className="absolute inset-0 size-full object-cover"
                  />
                </span>
              ))}
            </div>
            <Button
              className="mt-3.5 w-full"
              size="sm"
              disabled={making}
              onClick={() => void makeVersion()}
            >
              {making ? <Loader2 className="size-4 animate-spin" /> : null}
              Make this a new version
            </Button>
          </div>
        ) : null}
        {comments.length > 0 ? (
          <div className="bg-card rounded-[18px] border px-[18px] py-1">
            {comments.map((c) => (
              <div
                key={c.id}
                className="flex gap-3 border-b py-3.5 last:border-b-0"
              >
                <span className="bg-primary text-primary-foreground grid size-7 shrink-0 place-items-center rounded-full text-[11px] font-semibold">
                  {(c.author || "A").charAt(0).toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    <span className="text-sm font-semibold">
                      {c.author && !c.author.startsWith("Guest-")
                        ? c.author
                        : "A friend"}
                    </span>
                    <span className="text-muted-foreground font-mono text-[11px]">
                      {c.ref}
                    </span>
                    <span className="text-muted-foreground ml-auto text-xs whitespace-nowrap">
                      {formatDistanceToNow(new Date(c.createdAt), {
                        addSuffix: true,
                      })}
                    </span>
                  </div>
                  <p className="text-foreground/85 mt-0.5 text-sm">{c.body}</p>
                </div>
              </div>
            ))}
          </div>
        ) : null}
      </aside>
    </div>
  );
}

function PhotoResult({ photo, rank }: { photo: Photo; rank: number }) {
  const line = changeLine(photo);
  const crop = photo.crops[0];
  return (
    <div>
      <div
        className={cn(
          "relative aspect-[2/3] overflow-hidden rounded-xl",
          crossing(photo) && "opacity-45",
        )}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- owner photos */}
        <img
          src={photo.url}
          alt=""
          className="absolute inset-0 size-full object-cover"
        />
        <span className="absolute top-2 left-2 grid size-[22px] place-items-center rounded-full bg-white text-[11px] font-bold text-black">
          {rank}
        </span>
        {crop ? (
          // The friend's framing: the zoom shrinks the visible window.
          <span
            className="absolute rounded-md border-2 border-dashed border-white"
            style={{
              width: `${100 / crop.zoom}%`,
              height: `${100 / crop.zoom}%`,
              left: `${crop.x * (1 - 1 / crop.zoom)}%`,
              top: `${crop.y * (1 - 1 / crop.zoom)}%`,
            }}
          />
        ) : null}
      </div>
      <div className="mt-2.5 flex h-1.5 overflow-hidden rounded-full bg-black/10 dark:bg-white/10">
        <i className="bg-primary" style={{ flex: photo.love }} />
        <i className="bg-primary/45" style={{ flex: photo.good }} />
        <i style={{ flex: photo.notForMe }} />
      </div>
      <div className="text-muted-foreground mt-1.5 flex items-center gap-2.5 font-mono text-[11px]">
        <span className="inline-flex items-center gap-1">
          <span className="inline-flex">
            <ThumbsUp className="size-3" />
            <ThumbsUp className="-ml-1.5 size-3" />
          </span>
          {photo.love}
        </span>
        <span className="inline-flex items-center gap-1">
          <ThumbsUp className="size-3" />
          {photo.good}
        </span>
        <span className="inline-flex items-center gap-1">
          <ThumbsDown className="size-3" />
          {photo.notForMe}
        </span>
      </div>
      <p
        className={cn(
          "mt-0.5 min-h-[18px] text-[12.5px]",
          line ? "text-primary" : "text-muted-foreground",
        )}
      >
        {line}
      </p>
    </div>
  );
}
