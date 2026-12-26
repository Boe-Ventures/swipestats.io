"use client";

import { useEffect, useState } from "react";
import {
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Crop,
  LayoutGrid,
  MessageCircle,
  Move,
  Pencil,
  Scissors,
  Send,
  ThumbsDown,
  ThumbsUp,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { cn } from "@/components/ui/lib/utils";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { cropStyle, type PhotoCrop } from "@/lib/photo-crop";
import { MAX_PROFILE_PHOTOS } from "@/lib/profile-compare/profile-fields";
import type {
  PhotoVerdictRating,
  PhotoVerdictSuggestion,
} from "@/server/db/schema";
import { PhotoCropper } from "@/app/app/profile-compare/[id]/photo-cropper";
import { ProviderIconChip } from "@/app/app/profile-compare/[id]/provider-icon-chip";
import type {
  SharePhoto,
  ShareVersion,
  Verdict,
  VerdictPatch,
  useFriendFeedback,
} from "./use-friend-feedback";

type Feedback = ReturnType<typeof useFriendFeedback>;

/** Two thumbs: the top of the three-step scale. */
export function LoveIcon({ className }: { className?: string }) {
  return (
    <span className={cn("relative inline-flex", className)}>
      <ThumbsUp className="size-[1em]" />
      <ThumbsUp className="-ml-[0.45em] size-[1em]" />
    </span>
  );
}

export const RATINGS: {
  value: PhotoVerdictRating;
  label: string;
  key: string;
}[] = [
  { value: -1, label: "Not for me", key: "1" },
  { value: 1, label: "Good", key: "2" },
  { value: 2, label: "Love it", key: "3" },
];

export function RatingGlyph({
  rating,
  className,
}: {
  rating: PhotoVerdictRating;
  className?: string;
}) {
  if (rating === 2) return <LoveIcon className={className} />;
  if (rating === 1) return <ThumbsUp className={cn("size-[1em]", className)} />;
  return <ThumbsDown className={cn("size-[1em]", className)} />;
}

const SUGGESTIONS: {
  value: PhotoVerdictSuggestion;
  label: string;
  icon: typeof Check;
}[] = [
  { value: "keep", label: "Keep", icon: Check },
  { value: "cut", label: "Cut it", icon: Scissors },
  { value: "crop", label: "Crop", icon: Crop },
  { value: "move", label: "Move", icon: Move },
];

const QUICK_NOTES = [
  "Lead with this",
  "Great smile",
  "Too dark",
  "Hard to see your face",
  "Looks dated",
];

export function suggestionLabel(verdict?: Verdict | null) {
  if (!verdict?.suggestion) return null;
  if (verdict.suggestion === "move" && verdict.position)
    return `Move to ${verdict.position}`;
  return SUGGESTIONS.find((s) => s.value === verdict.suggestion)?.label ?? null;
}

const stageArrow =
  "absolute top-1/2 hidden size-10 -translate-y-1/2 place-items-center rounded-full bg-black/40 text-white backdrop-blur-sm transition-colors hover:bg-black/60 lg:grid";

interface RateStageProps {
  versions: ShareVersion[];
  versionIndex: number;
  photoIndex: number;
  who: string;
  feedback: Feedback;
  ratedCount: number;
  totalPhotos: number;
  onGo: (versionIndex: number, photoIndex: number) => void;
  onNext: () => void;
  onPrev: () => void;
  onWrap: () => void;
  onExit: () => void;
}

export function RateStage({
  versions,
  versionIndex,
  photoIndex,
  who,
  feedback,
  ratedCount,
  totalPhotos,
  onGo,
  onNext,
  onPrev,
  onWrap,
  onExit,
}: RateStageProps) {
  const version = versions[versionIndex]!;
  const photo = version.photos[photoIndex]!;
  const verdict = feedback.byPhoto.get(photo.attachmentId);
  const [sheet, setSheet] = useState<"comment" | "change" | null>(null);

  const rate = (rating: PhotoVerdictRating) => {
    feedback.setVerdict.mutate({ attachmentId: photo.attachmentId, rating });
    // Let the choice show for a beat, then move on.
    window.setTimeout(onNext, 260);
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        target.closest("input, textarea, [contenteditable]")
      )
        return;
      if (event.key === "ArrowRight") onNext();
      else if (event.key === "ArrowLeft") onPrev();
      else {
        const match = RATINGS.find((r) => r.key === event.key);
        if (match) rate(match.value);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <div className="ss-ink dark fixed inset-0 z-50 flex flex-col">
      <VersionProgress
        versions={versions}
        versionIndex={versionIndex}
        className="px-4 pt-[max(10px,env(safe-area-inset-top))] lg:hidden"
      />
      <header className="flex h-14 shrink-0 items-center justify-between gap-3 px-4 lg:h-16 lg:border-b lg:border-white/10 lg:px-8">
        <button
          type="button"
          onClick={onExit}
          aria-label="Back to all versions"
          className="grid size-9 place-items-center rounded-full bg-white/10 lg:hidden"
        >
          <ChevronLeft className="size-[18px]" />
        </button>
        <span className="hidden text-[15px] font-semibold lg:block">
          SwipeStats
        </span>
        <div className="min-w-0 text-center lg:hidden">
          <div className="truncate text-[15px] font-semibold text-white">
            {version.name}
          </div>
          <div className="font-mono text-[11px] text-white/60">
            Photo {photoIndex + 1} of {version.photos.length}
          </div>
        </div>
        <nav className="hidden min-w-0 gap-1.5 overflow-x-auto lg:flex">
          {versions.map((v, i) => (
            <button
              key={v.id}
              type="button"
              onClick={() => onGo(i, firstNewIndex(v))}
              className={cn(
                "flex h-9 shrink-0 items-center gap-2 rounded-full border px-3.5 text-sm",
                i === versionIndex
                  ? "border-white bg-white font-semibold text-black"
                  : "border-white/15 text-white/80 hover:bg-white/10",
              )}
            >
              <ProviderIconChip config={v.config} className="size-5 rounded" />
              {v.name}
            </button>
          ))}
        </nav>
        <button
          type="button"
          onClick={onWrap}
          aria-label="See all photos in this version"
          className="grid size-9 place-items-center rounded-full bg-white/10 lg:hidden"
        >
          <LayoutGrid className="size-4" />
        </button>
        <span className="hidden shrink-0 font-mono text-xs text-white/60 lg:block">
          {ratedCount} of {totalPhotos} rated
        </span>
      </header>

      {/* On large screens the three columns sit together in the middle, and
          the photo grows with the window until either side runs out. */}
      <div className="flex min-h-0 flex-1 lg:overflow-y-auto lg:px-8 lg:py-7">
        <div className="flex min-h-0 w-full lg:m-auto lg:items-start lg:justify-center lg:gap-8 xl:gap-10">
          <aside className="hidden w-[180px] shrink-0 lg:block xl:w-[240px] 2xl:w-[300px]">
            <p className="font-mono text-[11px] tracking-wider text-white/50 uppercase">
              {version.name} photos
            </p>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {version.photos.map((p, i) => {
                const v = feedback.byPhoto.get(p.attachmentId);
                return (
                  <button
                    key={p.contentId}
                    type="button"
                    onClick={() => onGo(versionIndex, i)}
                    className={cn(
                      "relative aspect-[2/3] overflow-hidden rounded-lg",
                      i === photoIndex && "ring-2 ring-white",
                    )}
                  >
                    <PhotoImage photo={p} />
                    {v?.rating ? (
                      <MarkBadge
                        rating={v.rating}
                        className="absolute bottom-1.5 left-1.5"
                      />
                    ) : null}
                  </button>
                );
              })}
            </div>
            <p className="mt-5 text-[13px] leading-5 text-white/55">
              Use the arrow keys to move and 1, 2, 3 to rate.
            </p>
          </aside>

          <div className="flex min-w-0 flex-1 flex-col items-center lg:max-w-[720px] lg:min-w-[280px] lg:flex-[0_1_calc((100dvh-15rem)*2/3)]">
            <div className="flex min-h-0 w-full flex-1 items-center justify-center px-3 max-lg:[container-type:size] lg:flex-none lg:px-0">
              <div className="relative aspect-[2/3] w-[min(100cqw,calc(100cqh*2/3))] overflow-hidden rounded-[22px] bg-white/5 lg:w-full">
                <PhotoImage photo={photo} />
                <StoryBars count={version.photos.length} current={photoIndex} />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-4 pt-16 pb-4 text-xl font-bold text-white">
                  {who}
                </div>
                <button
                  type="button"
                  aria-label="Previous photo"
                  onClick={onPrev}
                  className="absolute inset-y-0 left-0 w-1/3 lg:hidden"
                />
                <button
                  type="button"
                  aria-label="Next photo"
                  onClick={onNext}
                  className="absolute inset-y-0 right-0 w-1/3 lg:hidden"
                />
                <button
                  type="button"
                  onClick={onPrev}
                  aria-label="Previous photo"
                  className={cn(stageArrow, "left-3")}
                >
                  <ChevronLeft className="size-5" />
                </button>
                <button
                  type="button"
                  onClick={onNext}
                  aria-label="Next photo"
                  className={cn(stageArrow, "right-3")}
                >
                  <ChevronRight className="size-5" />
                </button>
              </div>
            </div>

            <RatingRow
              value={verdict?.rating ?? null}
              onRate={rate}
              className="pt-5"
            />

            <div className="flex w-full gap-2.5 px-[18px] pt-4 lg:hidden">
              <GhostButton onClick={() => setSheet("comment")}>
                <MessageCircle className="size-4" />
                Comment
              </GhostButton>
              <GhostButton onClick={() => setSheet("change")}>
                <Pencil className="size-4" />
                {suggestionLabel(verdict) ?? "Suggest a change"}
              </GhostButton>
            </div>
            <p className="py-4 text-center font-mono text-[11px] text-white/45 lg:hidden">
              Tap a rating to go to the next photo
            </p>
          </div>

          <aside className="hidden w-[300px] shrink-0 lg:block xl:w-[340px] 2xl:w-[400px]">
            <div className="bg-card rounded-[18px] border p-5">
              <p className="font-semibold">Photo {photoIndex + 1}</p>
              <p className="text-muted-foreground font-mono text-xs">
                {verdict?.rating
                  ? `You rated it ${RATINGS.find((r) => r.value === verdict.rating)?.label}`
                  : "Not rated yet"}
              </p>
              <SuggestChange
                photo={photo}
                verdict={verdict}
                appName={version.config.name}
                onSave={(patch) =>
                  feedback.setVerdict.mutate({
                    attachmentId: photo.attachmentId,
                    ...patch,
                  })
                }
                className="mt-4"
              />
              <PhotoComment
                key={photo.contentId}
                onSend={(body) =>
                  feedback.comment.mutateAsync({
                    contentId: photo.contentId,
                    body,
                  })
                }
                className="mt-4"
                footer={
                  <Button size="sm" variant="outline" onClick={onNext}>
                    Next photo
                    <ArrowRight className="size-4" />
                  </Button>
                }
              />
            </div>
          </aside>
        </div>
      </div>

      <Dialog
        open={sheet === "comment"}
        onOpenChange={(open) => !open && setSheet(null)}
        size="sheet"
        title={`Photo ${photoIndex + 1} · ${version.name}`}
      >
        <PhotoComment
          key={photo.contentId}
          onSend={async (body) => {
            await feedback.comment.mutateAsync({
              contentId: photo.contentId,
              body,
            });
            setSheet(null);
          }}
        />
      </Dialog>
      <Dialog
        open={sheet === "change"}
        onOpenChange={(open) => !open && setSheet(null)}
        size="sheet"
        title="Suggest a change"
      >
        <SuggestChange
          photo={photo}
          verdict={verdict}
          appName={version.config.name}
          onSave={(patch) => {
            feedback.setVerdict.mutate({
              attachmentId: photo.attachmentId,
              ...patch,
            });
            if (patch.suggestion !== "crop") setSheet(null);
          }}
        />
      </Dialog>
    </div>
  );
}

export function firstNewIndex(version: ShareVersion) {
  return Math.max(
    0,
    version.photos.findIndex((p) => p.isNew),
  );
}

export function VersionProgress({
  versions,
  versionIndex,
  className,
}: {
  versions: ShareVersion[];
  versionIndex: number;
  className?: string;
}) {
  return (
    <div className={cn("flex gap-1", className)}>
      {versions.map((v, i) => (
        <span
          key={v.id}
          className={cn(
            "h-[3px] flex-1 rounded-full",
            i < versionIndex
              ? "bg-primary"
              : i === versionIndex
                ? "bg-foreground"
                : "bg-foreground/15",
          )}
        />
      ))}
    </div>
  );
}

export function PhotoImage({
  photo,
  className,
}: {
  photo: Pick<SharePhoto, "url" | "crop">;
  className?: string;
}) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- owner photos from blob storage
    <img
      src={photo.url}
      alt=""
      draggable={false}
      className={cn("absolute inset-0 size-full object-cover", className)}
      style={cropStyle(photo.crop)}
    />
  );
}

export function StoryBars({
  count,
  current,
}: {
  count: number;
  current: number;
}) {
  return (
    <div className="absolute inset-x-3 top-2.5 flex gap-1">
      {Array.from({ length: count }, (_, i) => (
        <span
          key={i}
          className={cn(
            "h-[3px] flex-1 rounded-full",
            i === current ? "bg-white" : "bg-white/40",
          )}
        />
      ))}
    </div>
  );
}

export function MarkBadge({
  rating,
  className,
}: {
  rating: PhotoVerdictRating;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex h-5 items-center rounded-full px-1.5 text-[11px] shadow-sm",
        rating === 2
          ? "bg-primary text-primary-foreground"
          : "bg-white text-black",
        className,
      )}
    >
      <RatingGlyph rating={rating} />
    </span>
  );
}

function RatingRow({
  value,
  onRate,
  className,
}: {
  value: PhotoVerdictRating | null;
  onRate: (rating: PhotoVerdictRating) => void;
  className?: string;
}) {
  return (
    <div className={cn("flex justify-center gap-10", className)}>
      {RATINGS.map((r) => {
        const on = value === r.value;
        return (
          <button
            key={r.value}
            type="button"
            onClick={() => onRate(r.value)}
            aria-pressed={on}
            className="flex flex-col items-center gap-2"
          >
            <span
              className={cn(
                "grid size-[60px] place-items-center rounded-full border text-[22px] transition-colors",
                on
                  ? "border-white bg-white text-black"
                  : "border-white/25 text-white hover:bg-white/10",
              )}
            >
              <RatingGlyph rating={r.value} />
            </span>
            <span
              className={cn(
                "text-[13px]",
                on ? "font-semibold text-white" : "text-white/70",
              )}
            >
              {r.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function GhostButton({
  children,
  onClick,
}: {
  children: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-white/15 text-[15px] font-medium text-white hover:bg-white/5"
    >
      {children}
    </button>
  );
}

function SuggestChange({
  photo,
  verdict,
  appName,
  onSave,
  className,
}: {
  photo: SharePhoto;
  verdict?: Verdict;
  appName: string;
  onSave: (patch: VerdictPatch) => void;
  className?: string;
}) {
  const [picked, setPicked] = useState<PhotoVerdictSuggestion | null>(
    verdict?.suggestion ?? null,
  );
  const [crop, setCrop] = useState<PhotoCrop | null>(
    verdict?.crop ?? photo.crop,
  );

  useEffect(() => {
    setPicked(verdict?.suggestion ?? null);
    setCrop(verdict?.crop ?? photo.crop);
    // Reset only when the photo changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photo.attachmentId]);

  const choose = (value: PhotoVerdictSuggestion) => {
    if (picked === value) {
      setPicked(null);
      onSave({ suggestion: null });
      return;
    }
    setPicked(value);
    if (value === "keep" || value === "cut") onSave({ suggestion: value });
  };

  return (
    <div className={className}>
      <div className="grid grid-cols-4 gap-2">
        {SUGGESTIONS.map(({ value, label, icon: Icon }) => (
          <button
            key={value}
            type="button"
            onClick={() => choose(value)}
            aria-pressed={picked === value}
            className={cn(
              "flex flex-col items-center gap-1 rounded-xl border py-2.5 text-[13px]",
              picked === value
                ? "border-primary text-primary font-semibold"
                : "hover:bg-muted",
            )}
          >
            <Icon className="size-4" />
            {label}
          </button>
        ))}
      </div>
      {picked === "crop" ? (
        <div className="mt-4">
          <PhotoCropper
            url={photo.url}
            crop={crop}
            onChange={setCrop}
            appName={appName}
          />
          <Button
            className="mt-3 w-full"
            onClick={() => {
              onSave({ suggestion: "crop", crop });
              toast.success("Crop suggested");
            }}
          >
            Suggest this crop
          </Button>
        </div>
      ) : null}
      {picked === "move" ? (
        <div className="mt-4">
          <p className="text-muted-foreground text-[13px]">Move to</p>
          <div className="mt-2 grid grid-cols-6 gap-1.5">
            {Array.from({ length: MAX_PROFILE_PHOTOS }, (_, i) => i + 1).map(
              (position) => (
                <button
                  key={position}
                  type="button"
                  onClick={() => onSave({ suggestion: "move", position })}
                  className={cn(
                    "h-10 rounded-lg border text-sm font-semibold",
                    verdict?.suggestion === "move" &&
                      verdict.position === position
                      ? "bg-primary text-primary-foreground border-primary"
                      : "hover:bg-muted",
                  )}
                >
                  {position}
                </button>
              ),
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function PhotoComment({
  onSend,
  className,
  footer,
}: {
  onSend: (body: string) => Promise<unknown>;
  className?: string;
  footer?: React.ReactNode;
}) {
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);

  const send = async () => {
    const text = body.trim();
    if (!text) return;
    setSending(true);
    try {
      await onSend(text);
      setBody("");
      toast.success("Comment sent");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className={className}>
      <div className="flex flex-wrap gap-1.5">
        {QUICK_NOTES.map((note) => (
          <button
            key={note}
            type="button"
            onClick={() =>
              setBody((b) => (b.trim() ? `${b.trim()} ${note}.` : `${note}.`))
            }
            className="hover:bg-muted rounded-full border px-3 py-1.5 text-[13px]"
          >
            {note}
          </button>
        ))}
      </div>
      <Textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        placeholder="Add a comment"
        rows={3}
        maxLength={2000}
        className="mt-3 resize-none"
      />
      <div className="mt-3 flex items-center justify-end gap-2">
        {footer}
        <Button size="sm" onClick={send} disabled={sending || !body.trim()}>
          <Send className="size-4" />
          Send
        </Button>
      </div>
    </div>
  );
}
