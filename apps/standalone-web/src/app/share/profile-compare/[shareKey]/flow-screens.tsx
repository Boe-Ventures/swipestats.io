"use client";

import { useState } from "react";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  MessageCircle,
  Plus,
  Send,
  X,
} from "lucide-react";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button, ButtonLink } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/components/ui/lib/utils";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { MAX_PROFILE_PHOTOS } from "@/lib/profile-compare/profile-fields";
import { ProviderIconChip } from "@/app/app/profile-compare/[id]/provider-icon-chip";
import {
  MarkBadge,
  PhotoImage,
  StoryBars,
  VersionProgress,
  suggestionLabel,
} from "./rate-stage";
import { FullProfileDialog } from "./full-profile-dialog";
import type { SharePhoto, ShareVersion, Verdict } from "./use-friend-feedback";

// ---- Landing -------------------------------------------------------------

/** Tap the right or left half to go through the photos, like in the apps. */
function VersionCard({
  version,
  who,
  onRate,
  onSeeProfile,
}: {
  version: ShareVersion;
  who: string;
  /** Without an index, rating starts at the first photo not seen before. */
  onRate: (photoIndex?: number) => void;
  onSeeProfile: () => void;
}) {
  const [current, setCurrent] = useState(0);
  const count = version.photos.length;
  const step = (by: number) => setCurrent((n) => (n + by + count) % count);
  const following = version.photos[(current + 1) % count]!;

  return (
    <div className="flex w-[min(64vw,250px)] shrink-0 snap-start flex-col gap-2.5 lg:w-[clamp(260px,calc((100dvh-380px)*0.667),400px)]">
      <div className="group relative aspect-[2/3] overflow-hidden rounded-[20px] bg-black/5">
        {/* The next photo loads behind this one, so a tap shows it at once. */}
        {count > 1 && (
          <PhotoImage key={following.contentId} photo={following} />
        )}
        <PhotoImage
          key={version.photos[current]!.contentId}
          photo={version.photos[current]!}
        />
        <StoryBars count={count} current={current} />
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-4 pt-14 pb-3.5 text-lg font-bold text-white">
          {who}
        </div>
        {count > 1 &&
          [
            { by: -1, label: "Previous photo", side: "left-0 justify-start" },
            { by: 1, label: "Next photo", side: "right-0 justify-end" },
          ].map(({ by, label, side }) => (
            <button
              key={by}
              type="button"
              aria-label={`${label} in ${version.name}`}
              onClick={() => step(by)}
              className={cn(
                "group/tap absolute inset-y-0 flex w-1/2 touch-manipulation items-center px-3 outline-none",
                side,
              )}
            >
              <span className="grid size-9 place-items-center rounded-full bg-black/40 text-white opacity-0 backdrop-blur-sm transition-opacity group-focus-visible/tap:opacity-100 group-focus-visible/tap:ring-2 group-focus-visible/tap:ring-white [@media(hover:hover)]:group-hover:opacity-100">
                {by < 0 ? (
                  <ChevronLeft className="size-4" />
                ) : (
                  <ChevronRight className="size-4" />
                )}
              </span>
            </button>
          ))}
      </div>
      <div className="flex items-center justify-between gap-2">
        <span className="text-foreground flex min-w-0 items-center gap-2 text-[14px] font-semibold">
          <ProviderIconChip
            config={version.config}
            className="size-[22px] rounded-md"
          />
          <span className="truncate">{version.name}</span>
        </span>
        <span className="text-muted-foreground shrink-0 font-mono text-[11px]">
          {count} photos
        </span>
      </div>
      <div className="flex gap-2">
        <Button
          variant="outline"
          size="sm"
          className="flex-1"
          onClick={onSeeProfile}
        >
          See full profile
        </Button>
        <Button
          variant="outline"
          size="sm"
          aria-label={`Rate ${version.name}`}
          onClick={() => onRate(current || undefined)}
        >
          Rate
        </Button>
      </div>
    </div>
  );
}

export function Landing({
  versions,
  shareKey,
  who,
  age,
  ratedCount,
  totalPhotos,
  onStart,
  onOpenVersion,
  onCommentAll,
  onBuild,
}: {
  versions: ShareVersion[];
  shareKey: string;
  who: string;
  age: number | null;
  ratedCount: number;
  totalPhotos: number;
  onStart: () => void;
  onOpenVersion: (index: number, photoIndex?: number) => void;
  onCommentAll: () => void;
  onBuild: () => void;
}) {
  const [profile, setProfile] = useState<ShareVersion | null>(null);
  const allRated = totalPhotos > 0 && ratedCount >= totalPhotos;
  const start = allRated ? (
    <Button size="lg" onClick={onBuild}>
      See your version
      <ArrowRight className="size-4" />
    </Button>
  ) : (
    <Button size="lg" onClick={onStart}>
      {ratedCount > 0 ? "Keep rating" : "Rate the photos"}
      <ArrowRight className="size-4" />
    </Button>
  );
  const commentAll = (
    <Button size="lg" variant="outline" onClick={onCommentAll}>
      <MessageCircle className="size-4" />
      Comment on everything
    </Button>
  );

  const build = (
    <ButtonLink size="lg" variant="outline" href={`/share/create/${shareKey}`}>
      Build a profile
    </ButtonLink>
  );

  return (
    <main className="bg-muted/50 dark:bg-background min-w-0 flex-1 pt-6 pb-10 lg:pt-8">
      <div className="mx-auto max-w-[1600px] px-[18px] sm:px-6 lg:px-10">
        <div className="flex items-center gap-2">
          <Avatar className="size-6">
            <AvatarFallback className="bg-primary text-primary-foreground text-[11px] font-semibold">
              {who.charAt(0).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <span className="text-muted-foreground text-[13px]">
            {who} wants your take
          </span>
        </div>
        <div className="mt-2 lg:flex lg:items-end lg:justify-between lg:gap-8">
          <div>
            <h1 className="text-foreground text-[clamp(29px,4vw,44px)] leading-[1.04] font-bold tracking-[-0.035em]">
              What do you think of {who}&apos;s photos?
            </h1>
            <p className="text-muted-foreground mt-1.5 text-[14px] lg:text-[15px]">
              {versions.length} {versions.length === 1 ? "version" : "versions"}{" "}
              of the same profile, {totalPhotos} photos in all.
              <span className="hidden lg:inline"> One tap per photo.</span>
            </p>
          </div>
          <div className="hidden shrink-0 gap-2 lg:flex">
            {build}
            {commentAll}
            {start}
          </div>
        </div>
      </div>

      <div className="mt-5 flex snap-x snap-mandatory scroll-px-[18px] gap-3 overflow-x-auto px-[18px] pb-2 sm:scroll-px-6 sm:px-6 lg:mt-7 lg:scroll-px-10 lg:gap-6 lg:px-10">
        {versions.map((version, i) => (
          <VersionCard
            key={version.id}
            version={version}
            who={who}
            onRate={(photo) => onOpenVersion(i, photo)}
            onSeeProfile={() => setProfile(version)}
          />
        ))}
      </div>

      <div className="flex flex-col gap-2.5 px-[18px] pt-5 sm:px-6 lg:hidden">
        {start}
        {commentAll}
        {build}
        <p className="text-muted-foreground pt-2 text-center text-[12.5px]">
          One tap per photo. Comments and edits are optional.
        </p>
      </div>

      <FullProfileDialog
        version={profile}
        who={who}
        age={age}
        onClose={() => setProfile(null)}
      />
    </main>
  );
}

// ---- After each version --------------------------------------------------

export function VersionWrap({
  versions,
  versionIndex,
  byPhoto,
  onBack,
  onNext,
  onOpenPhoto,
  onNote,
}: {
  versions: ShareVersion[];
  versionIndex: number;
  byPhoto: Map<string, Verdict>;
  onBack: () => void;
  onNext: () => void;
  onOpenPhoto: (photoIndex: number) => void;
  onNote: (body: string) => Promise<unknown>;
}) {
  const version = versions[versionIndex]!;
  const next = versions[versionIndex + 1];
  const marks = version.photos.map((p) => byPhoto.get(p.attachmentId));
  const tally = (r: number) => marks.filter((m) => m?.rating === r).length;
  const changes = marks.filter((m) => m?.suggestion).length;
  const nextNew = next?.photos.filter((p) => p.isNew).length ?? 0;
  const nextRepeats = next ? next.photos.length - nextNew : 0;

  return (
    <FlowScreen
      versions={versions}
      versionIndex={versionIndex + 1}
      title={`${version.name} · done`}
      onBack={onBack}
      footer={
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <div className="text-muted-foreground font-mono text-[11px]">
              Next up
            </div>
            <div className="mt-0.5 flex items-center gap-2 font-semibold">
              {next ? (
                <>
                  <ProviderIconChip
                    config={next.config}
                    className="size-5 rounded"
                  />
                  <span className="truncate">
                    {next.name} · {nextNew} new{" "}
                    {nextNew === 1 ? "photo" : "photos"}
                  </span>
                </>
              ) : (
                "Your version"
              )}
            </div>
          </div>
          <Button onClick={onNext}>
            Next
            <ArrowRight className="size-4" />
          </Button>
        </div>
      }
    >
      <p className="text-muted-foreground font-mono text-[11px] tracking-wider uppercase">
        Your take on this version
      </p>
      <div className="mt-2.5 grid grid-cols-3 gap-2 sm:grid-cols-6">
        {version.photos.map((photo, i) => (
          <MarkedTile
            key={photo.contentId}
            photo={photo}
            verdict={marks[i]}
            onClick={() => onOpenPhoto(i)}
          />
        ))}
      </div>
      <div className="text-muted-foreground mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[13px]">
        <span>{tally(2)} love it</span>
        <span>{tally(1)} good</span>
        <span>{tally(-1)} not for me</span>
        <span>
          {changes} {changes === 1 ? "change" : "changes"}
        </span>
      </div>
      <NoteBox
        key={version.id}
        placeholder="A note on this version"
        onSend={onNote}
        className="mt-5"
      />
      {next && nextRepeats > 0 ? (
        <p className="text-muted-foreground mt-4 text-[13px]">
          {next.name} repeats {nextRepeats}{" "}
          {nextRepeats === 1 ? "photo" : "photos"} you already rated, so only{" "}
          {nextNew} {nextNew === 1 ? "is" : "are"} left.
        </p>
      ) : null}
    </FlowScreen>
  );
}

// ---- Your version --------------------------------------------------------

export interface BuildResult {
  stack: SharePhoto[];
  includeVersion: boolean;
  note: string;
  name: string;
}

/** The friend's version, prefilled from what they loved, then what was good. */
export function prefillStack(
  versions: ShareVersion[],
  byPhoto: Map<string, Verdict>,
) {
  const unique = versions.flatMap((v) => v.photos.filter((p) => p.isNew));
  const score = (p: SharePhoto) => byPhoto.get(p.attachmentId)?.rating ?? 0;
  return unique
    .filter(
      (p) => score(p) > 0 && byPhoto.get(p.attachmentId)?.suggestion !== "cut",
    )
    .sort((a, b) => score(b) - score(a))
    .slice(0, MAX_PROFILE_PHOTOS);
}

export function YourVersion({
  versions,
  byPhoto,
  who,
  guestName,
  sending,
  onBack,
  onSend,
}: {
  versions: ShareVersion[];
  byPhoto: Map<string, Verdict>;
  who: string;
  guestName: string | null;
  sending: boolean;
  onBack: () => void;
  onSend: (result: BuildResult) => void;
}) {
  const [stack, setStack] = useState(() => prefillStack(versions, byPhoto));
  const [selected, setSelected] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  const [includeVersion, setIncludeVersion] = useState(true);
  const [note, setNote] = useState("");
  const [name, setName] = useState(guestName ?? "");
  const all = versions.flatMap((v) => v.photos.filter((p) => p.isNew));
  const rest = all.filter(
    (p) => !stack.some((s) => s.attachmentId === p.attachmentId),
  );

  const tap = (index: number) => {
    if (selected === null) return setSelected(index);
    if (selected !== index) {
      setStack((s) => {
        const next = [...s];
        [next[selected], next[index]] = [next[index]!, next[selected]!];
        return next;
      });
    }
    setSelected(null);
  };

  return (
    <FlowScreen
      versions={versions}
      versionIndex={versions.length}
      title="Your version"
      onBack={onBack}
      footer={
        <Button
          size="lg"
          className="w-full"
          disabled={
            sending || (includeVersion && stack.length === 0 && !note.trim())
          }
          onClick={() => onSend({ stack, includeVersion, note, name })}
        >
          Send to {who}
          <Send className="size-4" />
        </Button>
      }
    >
      <h1 className="text-foreground text-[26px] leading-[1.08] font-bold tracking-[-0.03em]">
        Your version, from the photos you loved
      </h1>
      <p className="text-muted-foreground mt-1.5 text-[13.5px]">
        Ordered by your ratings. Tap two photos to swap them.
      </p>
      <div className="mt-3.5 grid grid-cols-3 gap-2 sm:grid-cols-6">
        {stack.map((photo, i) => (
          <div key={photo.attachmentId} className="relative">
            <button
              type="button"
              onClick={() => tap(i)}
              className={cn(
                "relative block aspect-[2/3] w-full overflow-hidden rounded-xl",
                selected === i && "ring-primary ring-2 ring-offset-2",
              )}
            >
              <PhotoImage photo={photo} />
              <span className="absolute top-1.5 left-1.5 grid size-5 place-items-center rounded-full bg-white text-[11px] font-bold text-black">
                {i + 1}
              </span>
              {byPhoto.get(photo.attachmentId)?.rating ? (
                <MarkBadge
                  rating={byPhoto.get(photo.attachmentId)!.rating!}
                  className="absolute bottom-1.5 left-1.5"
                />
              ) : null}
            </button>
            <button
              type="button"
              aria-label="Remove photo"
              onClick={() => {
                setSelected(null);
                setStack((s) => s.filter((_, j) => j !== i));
              }}
              className="absolute top-1.5 right-1.5 grid size-5 place-items-center rounded-full bg-black/60 text-white"
            >
              <X className="size-3" />
            </button>
          </div>
        ))}
        {stack.length < MAX_PROFILE_PHOTOS && rest.length > 0 ? (
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="text-muted-foreground flex aspect-[2/3] flex-col items-center justify-center gap-1 rounded-xl border-[1.5px] border-dashed text-[12px]"
          >
            <Plus className="size-4" />
            Add
          </button>
        ) : null}
      </div>

      <Textarea
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder={`Anything else for ${who}?`}
        rows={3}
        maxLength={2000}
        className="bg-background mt-4 resize-none"
      />
      <div className="mt-3 flex items-center gap-3">
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Your name (optional)"
          maxLength={100}
          className="bg-background h-9 flex-1"
        />
        <label className="flex shrink-0 items-center gap-2 text-[13px]">
          Include my version
          <Switch
            checked={includeVersion}
            onCheckedChange={setIncludeVersion}
          />
        </label>
      </div>

      <Dialog
        open={adding}
        onOpenChange={setAdding}
        size="sheet"
        title="Add a photo"
      >
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {rest.map((photo) => (
            <button
              key={photo.attachmentId}
              type="button"
              onClick={() => {
                setStack((s) => [...s, photo]);
                setAdding(false);
              }}
              className="relative aspect-[2/3] overflow-hidden rounded-xl"
            >
              <PhotoImage photo={photo} />
              {byPhoto.get(photo.attachmentId)?.rating ? (
                <MarkBadge
                  rating={byPhoto.get(photo.attachmentId)!.rating!}
                  className="absolute bottom-1.5 left-1.5"
                />
              ) : null}
            </button>
          ))}
        </div>
      </Dialog>
    </FlowScreen>
  );
}

// ---- Sent ----------------------------------------------------------------

export function Sent({
  who,
  stack,
  summary,
  onChange,
}: {
  who: string;
  stack: SharePhoto[];
  summary: string;
  onChange: () => void;
}) {
  return (
    <main className="bg-muted/50 dark:bg-background flex min-h-0 flex-1 flex-col">
      <div className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
        {stack.length > 0 ? (
          <div className="flex gap-1.5">
            {stack.slice(0, 3).map((photo) => (
              <span
                key={photo.attachmentId}
                className="relative h-[82px] w-16 overflow-hidden rounded-[10px]"
              >
                <PhotoImage photo={photo} />
              </span>
            ))}
          </div>
        ) : null}
        <h1 className="text-foreground mt-5 text-[30px] font-bold tracking-[-0.03em]">
          Sent to {who}
        </h1>
        <p className="text-muted-foreground mt-1.5 max-w-sm text-[14px]">
          {summary}
        </p>
        <Button variant="outline" className="mt-5" onClick={onChange}>
          Change my answers
        </Button>
      </div>
      <div className="bg-card mx-[18px] mb-6 flex items-center gap-3.5 rounded-[14px] border p-4 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="min-w-0 flex-1">
          <div className="font-semibold">Want this for your own photos?</div>
          <div className="text-muted-foreground mt-0.5 text-[13px]">
            Put your profiles side by side and text friends the link.
          </div>
        </div>
        <ButtonLink href="/profile-compare" size="sm">
          Start
        </ButtonLink>
      </div>
    </main>
  );
}

// ---- Shared pieces -------------------------------------------------------

function FlowScreen({
  versions,
  versionIndex,
  title,
  onBack,
  footer,
  children,
}: {
  versions: ShareVersion[];
  versionIndex: number;
  title: string;
  onBack: () => void;
  footer: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <main className="bg-muted/50 dark:bg-background flex min-h-0 flex-1 flex-col">
      <div className="mx-auto w-full max-w-2xl flex-1 px-[18px] pb-6">
        <VersionProgress
          versions={versions}
          versionIndex={versionIndex}
          className="pt-2.5"
        />
        <div className="flex h-14 items-center justify-between">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back"
            className="bg-background grid size-9 place-items-center rounded-full border"
          >
            <ChevronLeft className="size-[18px]" />
          </button>
          <span className="text-[14px] font-semibold">{title}</span>
          <span className="size-9" />
        </div>
        {children}
      </div>
      <div className="bg-background sticky bottom-0 border-t px-[18px] pt-3.5 pb-[max(22px,env(safe-area-inset-bottom))]">
        <div className="mx-auto max-w-2xl">{footer}</div>
      </div>
    </main>
  );
}

function MarkedTile({
  photo,
  verdict,
  onClick,
}: {
  photo: SharePhoto;
  verdict?: Verdict;
  onClick: () => void;
}) {
  const change = suggestionLabel(verdict);
  return (
    <button
      type="button"
      onClick={onClick}
      className="relative aspect-[2/3] overflow-hidden rounded-xl"
    >
      <PhotoImage photo={photo} />
      <span className="absolute bottom-1.5 left-1.5 flex gap-1">
        {verdict?.rating ? <MarkBadge rating={verdict.rating} /> : null}
        {change ? (
          <span className="inline-flex h-5 items-center rounded-full bg-white px-1.5 text-[10.5px] font-medium text-black shadow-sm">
            {change}
          </span>
        ) : null}
      </span>
    </button>
  );
}

function NoteBox({
  placeholder,
  onSend,
  className,
}: {
  placeholder: string;
  onSend: (body: string) => Promise<unknown>;
  className?: string;
}) {
  const [body, setBody] = useState("");
  const [sent, setSent] = useState(false);
  const submit = async () => {
    const text = body.trim();
    if (!text) return;
    await onSend(text);
    setBody("");
    setSent(true);
  };
  return (
    <div className={cn("flex gap-2", className)}>
      <Input
        value={body}
        onChange={(e) => setBody(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") void submit();
        }}
        placeholder={sent ? "Sent. Add another?" : placeholder}
        maxLength={2000}
        className="bg-background h-11 flex-1"
      />
      <Button
        variant="outline"
        className="h-11"
        disabled={!body.trim()}
        onClick={() => void submit()}
        aria-label="Send note"
      >
        <Send className="size-4" />
      </Button>
    </div>
  );
}
