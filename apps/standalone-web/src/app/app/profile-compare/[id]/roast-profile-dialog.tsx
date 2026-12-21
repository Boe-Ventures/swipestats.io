"use client";

import { useEffect, useState, type ReactNode } from "react";
import Image from "next/image";
import {
  Flame,
  RefreshCw,
  Copy,
  Check,
  Sparkles,
  Images,
  AlignLeft,
  MessageSquareText,
  Trophy,
  ImagePlus,
  Plus,
  UtensilsCrossed,
  Search,
  Trash2,
  Share2,
  ExternalLink,
  Crop,
  ArrowUpToLine,
  Download,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useDomain, type RouterOutputs } from "@/domain/react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  SimpleDialog,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { SwipeStatsMark } from "@/components/ui/SwipeStatsMark";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { toast } from "@/components/ui/toast";
import { cn } from "@/components/ui/lib/utils";
import { useSubscription } from "@/hooks/useSubscription";
import { useUpgrade } from "@/contexts/UpgradeContext";
import { TONES, type Tone } from "@/components/roast/tones.client";
import {
  RoastLoadingTheater,
  type LoadingStep,
} from "@/components/roast/roast-loading-theater";
import { KEEP_CUT_STYLES } from "@/components/roast/roast-view";
import {
  DEFAULT_PROFILE_ROAST_LENS,
  PROFILE_ROAST_LENSES,
  PROFILE_ROAST_LENS_KEYS,
  type ProfileRoastLensKey,
} from "@/lib/ai/profile-roast-lenses";
import { cropStyle, type PhotoCrop } from "@/lib/photo-crop";
import { downloadCroppedPhoto } from "@/lib/photo-crop-download";
import { PhotoCropper } from "./photo-cropper";
import {
  VersionMaker,
  type DraftPhoto,
  type VersionDraft,
} from "./version-draft-row";
import { Spinner } from "@/components/ui/spinner";

type Roast = NonNullable<RouterOutputs["roast"]["getProfileRoast"]>;
type RoastPhoto = Roast["photos"][number];
type ProfileRoastLens = (typeof PROFILE_ROAST_LENSES)[ProfileRoastLensKey];

const CREATOR_LENS_TONE: Tone = "mild";
const ROAST_STAGE_CLASS = "min-h-[300px]";

interface RoastProfileDialogProps {
  columnId: string;
  comparisonId: string;
  displayName: string;
  /** Roaster to show when the dialog opens. Defaults to SwipeStats. */
  initialLens?: ProfileRoastLensKey;
  /** Roastable photos (with an attachment) on this profile. */
  photoCount: number;
  /** Prompt answers on this profile. */
  promptCount: number;
  /** Whether the profile (or its comparison default) has a bio. */
  hasBio: boolean;
  /** Jump into the add-content flow from the empty state. */
  onAddContent: () => void;
  /** Move the photo to this 1-based slot among the profile's photos. */
  onMovePhoto?: (contentId: string, slot: number) => void;
  /** True while a move is saving. */
  isMovingPhoto?: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function RoastProfileDialog({
  columnId,
  comparisonId,
  displayName,
  initialLens = DEFAULT_PROFILE_ROAST_LENS,
  photoCount,
  promptCount,
  hasBio,
  onAddContent,
  onMovePhoto,
  isMovingPhoto,
  open,
  onOpenChange,
}: RoastProfileDialogProps) {
  const domain = useDomain();
  const queryClient = useQueryClient();
  const { effectiveTier } = useSubscription();
  const { openUpgradeModal } = useUpgrade();
  const isPaid = effectiveTier === "PLUS" || effectiveTier === "ELITE";

  // When re-roasting, swap the result for the tone picker again (no top pill
  // row). Reset whenever the dialog (re)opens so it never opens mid-pick.
  const [pickingTone, setPickingTone] = useState(false);
  const [selectedLens, setSelectedLens] = useState<ProfileRoastLensKey>(
    DEFAULT_PROFILE_ROAST_LENS,
  );
  const isCreatorLens = selectedLens !== DEFAULT_PROFILE_ROAST_LENS;
  useEffect(() => {
    if (!open) return;
    setPickingTone(false);
    setSelectedLens(initialLens);
  }, [open, initialLens]);

  const roastQueryOptions = domain.roast.getProfileRoast.queryOptions({
    input: { columnId, lens: selectedLens },
    ...{ enabled: open, refetchOnWindowFocus: false },
  });
  const roastQuery = useQuery(roastQueryOptions);

  const roastMutation = useMutation(
    domain.roast.roastProfile.mutationOptions({
      onSuccess: () => {
        void queryClient.invalidateQueries({
          queryKey: roastQueryOptions.queryKey,
        });
        // Refresh the comparison so the column's roast-status badge updates.
        void queryClient.invalidateQueries(
          domain.profileCompare.get.queryOptions({
            input: { id: comparisonId },
          }),
        );
      },
      onError: (error) => toast.error(error.message || "Roast failed"),
    }),
  );

  const mutationLens =
    roastMutation.variables?.lens ?? DEFAULT_PROFILE_ROAST_LENS;
  const mutationBelongsToSelectedLens = mutationLens === selectedLens;
  const roast: Roast | null =
    (mutationBelongsToSelectedLens ? roastMutation.data : null) ??
    roastQuery.data ??
    null;
  const activeTone =
    (mutationBelongsToSelectedLens ? roastMutation.variables?.tone : null) ??
    roast?.tone;
  const reRoastTone: Tone = activeTone ?? "mild";
  const isGenerating = roastMutation.isPending && mutationBelongsToSelectedLens;
  const isLoadingExisting = roastQuery.isLoading && !roast;

  // Pre-flight gate: the backend needs at least one photo or prompt to roast,
  // so when there's nothing yet we guide instead of letting a tone click fail.
  const notEnoughToRoast =
    !roast &&
    !isGenerating &&
    !isLoadingExisting &&
    photoCount === 0 &&
    promptCount === 0;

  // Idle: profile has roastable content but hasn't been roasted yet. The idle
  // state owns the tone picker, so the compact top selector steps aside until
  // there's a roast to re-roll.
  const isIdle =
    !roast && !isGenerating && !isLoadingExisting && !notEnoughToRoast;

  // AI Roast is a PLUS/ELITE feature. With no global kill-switch anymore, a free
  // user would otherwise just hit a FORBIDDEN error toast - so show an upgrade
  // card instead (a pre-existing roast from a prior subscription still shows
  // read-only; runRoast guards re-rolls).
  const showUpgrade = !isPaid && !roast;

  const runRoast = (tone: Tone) => {
    if (!isPaid) {
      openUpgradeModal({ feature: "aiRoast" });
      return;
    }
    roastMutation.mutate({ columnId, tone, lens: selectedLens });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Flame className="text-primary h-5 w-5" />
            Roast {displayName}
          </DialogTitle>
        </DialogHeader>

        {!notEnoughToRoast && (
          <LensSwitch
            selected={selectedLens}
            onSelect={(lens) => {
              setSelectedLens(lens);
              setPickingTone(false);
            }}
          />
        )}

        {/* Upgrade - free user, no roast: surface the paywall, not an error */}
        {showUpgrade && (
          <RoastUpgradeCard
            onUpgrade={() => openUpgradeModal({ feature: "aiRoast" })}
          />
        )}

        {/* Empty - not enough material to roast yet */}
        {notEnoughToRoast && !showUpgrade && (
          <RoastEmptyState
            displayName={displayName}
            hasBio={hasBio}
            onAddContent={onAddContent}
          />
        )}

        {/* Default roast owns heat. Creator lenses are their own voice/rubric. */}
        {!isCreatorLens &&
          (isIdle || pickingTone) &&
          !showUpgrade &&
          !isGenerating &&
          !isLoadingExisting &&
          !notEnoughToRoast && (
            <RoastIdleState
              displayName={displayName}
              isBusy={isGenerating}
              onPick={(tone) => {
                setPickingTone(false);
                runRoast(tone);
              }}
            />
          )}

        {isCreatorLens &&
          (isIdle || pickingTone) &&
          !showUpgrade &&
          !isGenerating &&
          !isLoadingExisting &&
          !notEnoughToRoast && (
            <CreatorLensIdleState
              lens={selectedLens}
              isBusy={isGenerating}
              onRun={() => {
                setPickingTone(false);
                runRoast(CREATOR_LENS_TONE);
              }}
            />
          )}

        {/* Loading - the wait is the show */}
        {(isGenerating || isLoadingExisting) && (
          <RoastLoadingState
            tone={reRoastTone}
            mode={isGenerating ? "roasting" : "loading"}
          />
        )}

        {/* Result */}
        {roast && !isGenerating && !pickingTone && (
          <ProfileRoastResult
            key={`${selectedLens}-${String(roast.updatedAt)}`}
            columnId={columnId}
            comparisonId={comparisonId}
            displayName={displayName}
            lens={selectedLens}
            roast={roast}
            onReRoast={() => {
              if (isCreatorLens) {
                runRoast(CREATOR_LENS_TONE);
                return;
              }
              setPickingTone(true);
            }}
            onDeleted={() => roastMutation.reset()}
            onMovePhoto={onMovePhoto}
            isMovingPhoto={isMovingPhoto}
            footer={(rewriteIndex) => (
              <ApplyCard
                columnId={columnId}
                comparisonId={comparisonId}
                lens={selectedLens}
                rewriteIndex={rewriteIndex}
                onApplied={() => onOpenChange(false)}
              />
            )}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

/**
 * A saved profile roast: the hero, photo verdicts, prompts, bio and what to
 * change. Shown in the roast dialog and inline on the Feedback tab.
 */
export function ProfileRoastResult({
  columnId,
  comparisonId,
  displayName,
  lens,
  roast,
  onReRoast,
  onDeleted,
  onMovePhoto,
  isMovingPhoto,
  footer,
  versionDraft,
}: {
  columnId: string;
  comparisonId: string;
  displayName: string;
  lens: ProfileRoastLensKey;
  roast: Roast;
  onReRoast: () => void;
  onDeleted?: () => void;
  onMovePhoto?: (contentId: string, slot: number) => void;
  isMovingPhoto?: boolean;
  /** Below the roast, given the selected bio rewrite. */
  footer?: (rewriteIndex: number | undefined) => ReactNode;
  /** Adds the third lineup row, where the user builds and saves a v2. */
  versionDraft?: VersionDraftOptions;
}) {
  const domain = useDomain();
  const queryClient = useQueryClient();

  // Which bio rewrite is selected, shared with the footer's apply action.
  const [rewriteIndex, setRewriteIndex] = useState(0);

  // Per-photo "look again" corrections, keyed by contentId, so a single-photo
  // re-roast swaps in at once. The server persists the patch too.
  const [photoOverrides, setPhotoOverrides] = useState<
    Record<string, RoastPhoto>
  >({});
  const handleReplacePhoto = (photo: RoastPhoto) => {
    const { contentId } = photo;
    if (!contentId) return;
    setPhotoOverrides((prev) => ({ ...prev, [contentId]: photo }));
  };

  const invalidate = () => {
    void queryClient.invalidateQueries(
      domain.roast.getProfileRoast.queryOptions({ input: { columnId, lens } }),
    );
    void queryClient.invalidateQueries(
      domain.profileCompare.get.queryOptions({ input: { id: comparisonId } }),
    );
  };

  // Dev-only escape hatch: wipe the saved roast so empty states can be
  // re-tested. The server refuses it in production.
  const isDev = process.env.NODE_ENV !== "production";
  const deleteRoastMutation = useMutation(
    domain.roast.deleteProfileRoast.mutationOptions({
      onSuccess: () => {
        onDeleted?.();
        invalidate();
        toast.success("Roast deleted");
      },
      onError: (error) =>
        toast.error(error.message || "Failed to delete roast"),
    }),
  );

  // Publish the roast (idempotent) and copy its public share link. Sharing
  // shares the roasted profile, never the parent comparison.
  const publishMutation = useMutation(
    domain.roast.publishProfileRoast.mutationOptions({
      onError: (error) =>
        toast.error(error.message || "Couldn't create a share link"),
    }),
  );
  const handleShare = async () => {
    const { shareKey } = await publishMutation.mutateAsync({ columnId, lens });
    if (!shareKey) return;
    const url = `${window.location.origin}/share/profile-roast/${shareKey}`;
    await navigator.clipboard.writeText(url);
    toast.success("Share link copied");
  };

  const hasWords = Boolean(roast.bio) || roast.prompts.length > 0;

  return (
    <div className="min-w-0 space-y-6">
      <HeroCard
        overall={roast.overall}
        lens={lens}
        isGenerating={false}
        onReRoast={onReRoast}
        onShare={() => void handleShare()}
        isSharing={publishMutation.isPending}
        onDeleteRoast={
          isDev
            ? () => deleteRoastMutation.mutate({ columnId, lens })
            : undefined
        }
        isDeleting={deleteRoastMutation.isPending}
      />

      {roast.photos.length > 0 && (
        <PhotoLineup
          photos={roast.photos.map(
            (p) => (p.contentId && photoOverrides[p.contentId]) || p,
          )}
          columnId={columnId}
          lens={lens}
          onReplacePhoto={handleReplacePhoto}
          comparisonId={comparisonId}
          appName={displayName}
          onMovePhoto={onMovePhoto}
          isMovingPhoto={isMovingPhoto}
          draft={
            versionDraft && {
              ...versionDraft,
              bioLabel: roast.bio?.rewrites[rewriteIndex]?.label,
              promptCount: roast.prompts.filter((p) => p.rewrite.trim()).length,
              rewriteIndex: roast.bio ? rewriteIndex : undefined,
            }
          }
        />
      )}

      {hasWords && (
        <div
          className={cn(
            "grid items-start gap-4",
            roast.bio &&
              roast.prompts.length > 0 &&
              "lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]",
          )}
        >
          {roast.bio && (
            <BioCard
              bio={roast.bio}
              selected={rewriteIndex}
              onSelect={setRewriteIndex}
            />
          )}
          {roast.prompts.length > 0 && <PromptsCard prompts={roast.prompts} />}
        </div>
      )}

      {footer?.(roast.bio ? rewriteIndex : undefined)}
    </div>
  );
}

interface VersionDraftOptions {
  /** The profile's name, e.g. "Tinder". */
  name: string;
  /** What the new copy will be called, e.g. "Tinder v2". */
  nextName: string;
  /** The newest version already made from this profile, if any. */
  existing?: { name: string; onOpen: () => void };
  /** A roasted photo's attachment, so the draft can save it. */
  attachmentIdOf: (contentId: string) => string | undefined;
  saving: boolean;
  onSave: (draft: VersionDraft, rewriteIndex: number | undefined) => void;
}

/**
 * The order a v2 gets: keeps first, then not sure, then cuts, each group in
 * today's order. Mirrors `applyRoast` on the server.
 */
function suggestedOrder(photos: RoastPhoto[]) {
  const rank = { keep: 0, maybe: 1, cut: 2 } as const;
  return photos
    .filter((p) => p.position !== null)
    .sort(
      (a, b) =>
        rank[a.keepOrCut] - rank[b.keepOrCut] || a.position! - b.position!,
    );
}

function LensSwitch({
  selected,
  onSelect,
}: {
  selected: ProfileRoastLensKey;
  onSelect: (lens: ProfileRoastLensKey) => void;
}) {
  return (
    <section>
      <div className="-mx-1 flex snap-x gap-2 overflow-x-auto px-1 pb-1">
        {PROFILE_ROAST_LENS_KEYS.map((key) => {
          const lens = PROFILE_ROAST_LENSES[key];
          const active = key === selected;
          return (
            <div
              key={key}
              className={cn(
                "flex min-h-48 w-[244px] shrink-0 snap-start flex-col rounded-xl border p-3 transition-colors sm:w-[260px]",
                active
                  ? "border-primary/40 bg-brand-50 text-brand-700 shadow-sm"
                  : "bg-background hover:bg-muted/60",
              )}
            >
              <button
                type="button"
                aria-pressed={active}
                onClick={() => onSelect(key)}
                className="focus-visible:ring-ring -m-1 flex flex-1 flex-col rounded-lg p-1 text-left focus-visible:ring-2 focus-visible:outline-none"
              >
                <span className="flex items-start gap-2">
                  <LensAvatar lens={lens} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">
                      {lens.creatorName}
                    </span>
                    <span className="text-muted-foreground block truncate text-xs">
                      {lens.handle ?? lens.label}
                    </span>
                  </span>
                  {active && (
                    <Check className="text-primary mt-0.5 h-4 w-4 shrink-0" />
                  )}
                </span>

                <span className="mt-3 block text-xs leading-snug">
                  {lens.promise}
                </span>
                <span className="text-muted-foreground mt-2 block text-xs leading-snug">
                  {lens.bestFor}
                </span>

                <span className="mt-3 flex flex-wrap gap-1">
                  {lens.tags.slice(0, 3).map((tag) => (
                    <span
                      key={tag}
                      className="bg-muted text-muted-foreground rounded-full px-2 py-0.5 text-[11px] font-medium"
                    >
                      {tag}
                    </span>
                  ))}
                </span>
              </button>

              {lens.profileUrl && (
                <a
                  href={lens.profileUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-muted-foreground hover:text-foreground mt-3 inline-flex w-fit items-center gap-1 text-xs font-medium transition-colors"
                >
                  {lens.handle ? "View profile" : "Visit site"}
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function LensAvatar({ lens }: { lens: ProfileRoastLens }) {
  if (lens.scope === "") {
    return (
      <span className="bg-primary text-primary-foreground flex h-11 w-11 shrink-0 items-center justify-center rounded-xl shadow-sm">
        <SwipeStatsMark className="h-7 w-7" />
      </span>
    );
  }

  return (
    <span className="relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-violet-500/15 text-xs font-bold text-violet-700 dark:text-violet-200">
      {lens.imageSrc ? (
        <Image
          src={lens.imageSrc}
          alt=""
          fill
          sizes="44px"
          className="object-cover"
        />
      ) : (
        lens.avatar
      )}
    </span>
  );
}

/* ---------------------------------------------------------------- *
 * Loading - the wait is the entertainment: dark hero matching the
 * result, a pulsing flame, rotating tone-aware status lines, and a
 * sequential analysis tracker.
 * ---------------------------------------------------------------- */

const LOADING_LINES: Record<Tone, string[]> = {
  helpful: [
    "Warming up the grill…",
    "Looking for the good stuff first…",
    "Reading your bio…",
    "Studying your best angles…",
    "Lining up some honest notes…",
    "Finding the easy wins…",
    "Being constructive, promise…",
    "Plating it up - gently…",
  ],
  mild: [
    "Warming up the grill…",
    "Counting your sunset photos…",
    "Squinting at photo three…",
    "Reading your bio. Interesting.",
    "Consulting the panel of judges…",
    "Taking notes, raising eyebrows…",
    "Workshopping a few zingers…",
    "Plating up a few light jabs…",
  ],
  spicy: [
    "Sharpening the knives…",
    "Counting the gym-mirror selfies…",
    "Zooming in on photo two. Brave.",
    "Reading your bio. Oh no.",
    "Cross-referencing every red flag…",
    "Alerting your matches…",
    "Preheating the burn unit…",
    "Pouring the hot sauce…",
  ],
};

const LOADING_STEPS: LoadingStep[] = [
  { label: "Photos", icon: Images },
  { label: "Bio", icon: AlignLeft },
  { label: "Prompts", icon: MessageSquareText },
  { label: "Verdict", icon: Trophy },
];

export function RoastLoadingState({
  tone,
  mode,
}: {
  tone: Tone;
  mode: "roasting" | "loading";
}) {
  return (
    <RoastLoadingTheater
      // Loading an existing roast is a quick fetch - no theater, just a label.
      active={mode === "roasting"}
      lines={LOADING_LINES[tone] ?? LOADING_LINES.mild}
      steps={LOADING_STEPS}
      // Pace the tracker to a realistic roast (~15s to reach the verdict).
      stepIntervalMs={5000}
      cardClassName={cn(ROAST_STAGE_CLASS, "flex flex-col justify-center")}
    />
  );
}

/* ---------------------------------------------------------------- *
 * Idle - has content, no roast yet. Make the choice the moment: three
 * heat levels as tappable cards, each owning its own vibe, so picking a
 * tone IS the call to action instead of "pick a tone above".
 * ---------------------------------------------------------------- */

function RoastIdleState({
  displayName,
  isBusy,
  onPick,
}: {
  displayName: string;
  isBusy: boolean;
  onPick: (tone: Tone) => void;
}) {
  return (
    <Empty className="border-0 px-0 py-4 md:p-0">
      <EmptyHeader>
        <div className="relative mx-auto mb-1 grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-rose-400 to-rose-600 shadow-lg shadow-rose-500/30">
          <Flame className="h-7 w-7 text-white" />
          <span className="ring-primary/50 absolute inset-0 animate-ping rounded-2xl ring-2" />
        </div>
        <EmptyTitle>Pick your heat</EmptyTitle>
        <EmptyDescription>
          Choose how hard we go on {displayName}. Switch tones and re-roast
          anytime.
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <div className="grid w-full gap-2 sm:grid-cols-3">
          {TONES.map((t) => (
            <button
              key={t.key}
              type="button"
              disabled={isBusy}
              onClick={() => onPick(t.key)}
              className="group focus-visible:ring-ring hover:border-primary/40 hover:bg-brand-50/60 flex flex-col items-center gap-1.5 rounded-xl border p-4 text-center transition-colors focus-visible:ring-2 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50"
            >
              <span className="text-2xl transition-transform group-hover:scale-110">
                {t.emoji}
              </span>
              <span className="text-sm font-semibold">{t.label}</span>
              <span className="text-muted-foreground text-xs leading-snug text-pretty">
                {t.blurb}
              </span>
            </button>
          ))}
        </div>
      </EmptyContent>
    </Empty>
  );
}

function CreatorLensIdleState({
  lens,
  isBusy,
  onRun,
}: {
  lens: ProfileRoastLensKey;
  isBusy: boolean;
  onRun: () => void;
}) {
  const lensMeta = PROFILE_ROAST_LENSES[lens];

  return (
    <Empty
      className={cn(
        ROAST_STAGE_CLASS,
        "justify-start border-0 px-0 pt-10 pb-6 md:px-0 md:pt-10 md:pb-6",
      )}
    >
      <EmptyHeader>
        <div className="relative mx-auto mb-2 grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-violet-400 to-rose-600 shadow-lg shadow-rose-500/30">
          {lensMeta.imageSrc ? (
            <Image
              src={lensMeta.imageSrc}
              alt=""
              fill
              sizes="56px"
              className="rounded-2xl object-cover"
            />
          ) : (
            <span className="text-sm font-bold text-white">
              {lensMeta.avatar}
            </span>
          )}
          <span className="ring-primary/50 absolute inset-0 animate-ping rounded-2xl ring-2" />
        </div>
        <EmptyTitle>{lensMeta.shortLabel} roast</EmptyTitle>
        <EmptyDescription>
          Run this profile through {lensMeta.creatorName}&apos;s rubric. The
          creator lens is the angle.
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button
          disabled={isBusy}
          onClick={onRun}
          className="bg-primary hover:bg-primary text-white"
        >
          {isBusy ? (
            <>
              <Spinner className="mr-2 h-4 w-4" />
              Roasting…
            </>
          ) : (
            <>
              <Sparkles className="mr-2 h-4 w-4" />
              Run {lensMeta.shortLabel} roast
            </>
          )}
        </Button>
      </EmptyContent>
    </Empty>
  );
}

/* ---------------------------------------------------------------- *
 * Empty - "not enough to roast". Guide, don't scold: cheeky art, a
 * short requirements checklist tied to the real backend gate, and a
 * jump into the add-content flow.
 * ---------------------------------------------------------------- */

function RoastEmptyState({
  displayName,
  hasBio,
  onAddContent,
}: {
  displayName: string;
  hasBio: boolean;
  onAddContent: () => void;
}) {
  return (
    <div className="px-2 py-6 text-center">
      {/* empty plate + flame spark */}
      <div className="relative mx-auto mb-5 h-24 w-24">
        <div className="grid h-24 w-24 place-items-center rounded-full border bg-gradient-to-b from-white to-zinc-100 shadow-inner dark:from-zinc-800 dark:to-zinc-900">
          <UtensilsCrossed className="text-muted-foreground/50 h-10 w-10" />
        </div>
        <div className="absolute -top-1 -right-1 grid h-9 w-9 rotate-6 place-items-center rounded-xl bg-gradient-to-br from-rose-400 to-rose-600 shadow-lg shadow-rose-500/30">
          <Flame className="h-5 w-5 text-white" />
        </div>
      </div>

      <h3 className="text-xl font-bold tracking-tight">
        Nothing to roast… yet
      </h3>
      <p className="text-muted-foreground mx-auto mt-2 max-w-sm text-sm leading-relaxed text-pretty">
        A good roast needs something to work with. Add a photo or two - and a
        bio if you&apos;re feeling brave - then come back. We&apos;ll tear it
        apart. Lovingly.
      </p>

      {/* requirements checklist */}
      <div className="mx-auto mt-6 max-w-sm divide-y overflow-hidden rounded-xl border text-left">
        <RequirementRow
          met={false}
          title="Add a photo or prompt"
          detail="More angles = more to (lovingly) make fun of."
          state="Required"
        />
        <RequirementRow
          met={hasBio}
          title="Write a bio"
          detail="Even one line gives us something to riff on."
          state={hasBio ? "Done" : "Optional"}
        />
      </div>

      <Button
        className="bg-primary hover:bg-primary mx-auto mt-6 w-full max-w-sm text-white"
        onClick={onAddContent}
      >
        <ImagePlus className="mr-2 h-4 w-4" />
        Add content
      </Button>
      <p className="text-muted-foreground mt-3 text-xs">
        You can roast {displayName} once there&apos;s something on the profile.
      </p>
    </div>
  );
}

function RequirementRow({
  met,
  title,
  detail,
  state,
}: {
  met: boolean;
  title: string;
  detail: string;
  state: string;
}) {
  return (
    <div className="bg-card flex items-center gap-3 p-3">
      <span
        className={cn(
          "grid h-6 w-6 shrink-0 place-items-center rounded-md",
          met
            ? "bg-green-500/15 text-green-600 dark:text-green-400"
            : "bg-primary/15 text-primary",
        )}
      >
        {met ? (
          <Check className="h-3.5 w-3.5" />
        ) : (
          <Plus className="h-3.5 w-3.5" />
        )}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">{title}</p>
        <p className="text-muted-foreground text-xs">{detail}</p>
      </div>
      <span
        className={cn(
          "shrink-0 text-xs font-bold",
          met ? "text-green-600 dark:text-green-400" : "text-primary",
        )}
      >
        {state}
      </span>
    </div>
  );
}

function HeroCard({
  overall,
  lens,
  isGenerating,
  onReRoast,
  onShare,
  isSharing,
  onDeleteRoast,
  isDeleting,
}: {
  overall: Roast["overall"];
  lens: ProfileRoastLensKey;
  isGenerating: boolean;
  onReRoast: () => void;
  /** Publishes the roast (verdicts + photos + profile preview) and copies the link. */
  onShare: () => void;
  isSharing?: boolean;
  /** Dev-only: present only outside production. */
  onDeleteRoast?: () => void;
  isDeleting?: boolean;
}) {
  const lensMeta = PROFILE_ROAST_LENSES[lens];
  const isCreatorLens = lens !== DEFAULT_PROFILE_ROAST_LENS;

  const byline = (
    <>
      {lensMeta.creatorName}
      {lensMeta.handle ? ` · ${lensMeta.handle}` : null}
    </>
  );

  return (
    <div className="bg-ink text-ink-foreground grid gap-5 rounded-2xl p-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:p-6">
      <div className="min-w-0">
        <Badge
          variant="secondary"
          className="text-ink-foreground border-0 bg-white/10 font-semibold"
        >
          {overall.tagline}
        </Badge>
        <p className="mt-3 font-serif text-2xl leading-snug italic sm:text-3xl">
          {overall.headline}
        </p>
        <p className="text-ink-muted-foreground mt-2 max-w-3xl text-sm leading-relaxed">
          {overall.verdict}
        </p>
        <div className="text-ink-muted-foreground mt-4 flex items-center gap-2 text-xs">
          <HeroLensAvatar lens={lensMeta} />
          {lensMeta.profileUrl ? (
            <a
              href={lensMeta.profileUrl}
              target="_blank"
              rel="noreferrer"
              className="hover:text-ink-foreground inline-flex min-w-0 items-center gap-1"
            >
              <span className="truncate">{byline}</span>
              <ExternalLink className="size-3 shrink-0" />
            </a>
          ) : (
            <span className="truncate">{byline}</span>
          )}
        </div>
      </div>
      <div className="flex flex-col gap-2 sm:min-w-40">
        <Button
          className="bg-ink-foreground text-ink hover:bg-ink-foreground/90"
          disabled={isSharing}
          onClick={onShare}
        >
          {isSharing ? (
            <Spinner className="size-4" />
          ) : (
            <Share2 className="size-4" />
          )}
          {isSharing ? "Sharing…" : "Share the roast"}
        </Button>
        <Button
          variant="outline"
          className="border-ink-border text-ink-foreground hover:text-ink-foreground bg-transparent hover:bg-white/10"
          disabled={isGenerating}
          onClick={onReRoast}
        >
          <RefreshCw className="size-4" />
          {isCreatorLens ? "Run again" : "Roast again"}
        </Button>
        {onDeleteRoast && (
          <Button
            size="sm"
            variant="ghost"
            disabled={isDeleting}
            onClick={onDeleteRoast}
            title="Dev only - delete this saved roast from the database"
            className="text-red-300 hover:bg-red-500/10 hover:text-red-200"
          >
            <Trash2 className="size-4" />
            {isDeleting ? "Deleting…" : "Delete roast · Dev"}
          </Button>
        )}
      </div>
    </div>
  );
}

function HeroLensAvatar({ lens }: { lens: ProfileRoastLens }) {
  if (lens.scope === "") {
    return (
      <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-white/10 text-white">
        <SwipeStatsMark className="size-4" />
      </span>
    );
  }

  return (
    <span className="relative flex size-6 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white/10 text-[10px] font-bold text-white">
      {lens.imageSrc ? (
        <Image
          src={lens.imageSrc}
          alt=""
          fill
          sizes="24px"
          className="object-cover"
        />
      ) : (
        lens.avatar
      )}
    </span>
  );
}

function PhotoLineup({
  photos,
  columnId,
  lens,
  onReplacePhoto,
  comparisonId,
  appName,
  onMovePhoto,
  isMovingPhoto,
  draft,
}: {
  photos: RoastPhoto[];
  columnId: string;
  lens: ProfileRoastLensKey;
  onReplacePhoto: (photo: RoastPhoto) => void;
  comparisonId: string;
  appName: string;
  onMovePhoto?: (contentId: string, slot: number) => void;
  isMovingPhoto?: boolean;
  draft?: VersionDraftOptions & {
    bioLabel?: string;
    promptCount: number;
    rewriteIndex: number | undefined;
  };
}) {
  // Today's order. Verdicts for photos since deleted have no slot: last.
  const now = [...photos].sort(
    (a, b) => (a.position ?? Infinity) - (b.position ?? Infinity),
  );
  const suggested = suggestedOrder(now);
  const changed = suggested.some((p, i) => p.position !== i + 1);
  // The photos the roast pulls forward; the rest just shift to make room.
  const up = suggested.filter((p, i) => p.position! > i + 1).length;
  const [selected, setSelected] = useState(0);
  const current = now[Math.min(selected, now.length - 1)];

  const counts = { keep: 0, maybe: 0, cut: 0 };
  for (const p of photos) counts[p.keepOrCut]++;

  // The draft's photos: roasted photos that still have an attachment.
  const asDraft = (p: RoastPhoto): DraftPhoto[] => {
    const attachmentId = p.contentId && draft?.attachmentIdOf(p.contentId);
    return attachmentId && p.url
      ? [
          {
            attachmentId,
            url: p.url,
            crop: p.crop,
            suggestedCrop: p.suggestedCrop,
            contentId: p.contentId!,
          },
        ]
      : [];
  };

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-base font-semibold">Photos</h3>
        <div className="flex gap-1.5 text-[11px] font-medium">
          {(["keep", "maybe", "cut"] as const).map((k) =>
            counts[k] > 0 ? (
              <span
                key={k}
                className={cn("rounded-full px-2 py-0.5", KEEP_CUT_STYLES[k])}
              >
                {counts[k]} {k}
              </span>
            ) : null,
          )}
        </div>
      </div>

      <div className="bg-card space-y-4 rounded-2xl border p-4 sm:p-5">
        <LineupRow label="Now" sub={appName}>
          {now.map((p, i) => (
            <LineupTile
              key={p.contentId ?? i}
              photo={p}
              slot={p.position ?? i + 1}
              selected={p === current}
              onSelect={() => setSelected(i)}
            >
              <Badge
                className={cn(
                  "border-0 capitalize",
                  KEEP_CUT_STYLES[p.keepOrCut],
                )}
              >
                {p.keepOrCut}
              </Badge>
            </LineupTile>
          ))}
        </LineupRow>

        {changed && (
          <>
            <div className="border-t" />
            <LineupRow
              label="Suggested"
              sub={`${up} ${up === 1 ? "photo moves" : "photos move"} up`}
            >
              {suggested.map((p, i) => (
                <LineupTile
                  key={p.contentId ?? i}
                  photo={p}
                  slot={i + 1}
                  selected={p === current}
                  moved={p.position! > i + 1}
                  onSelect={() => setSelected(now.indexOf(p))}
                >
                  <span className="text-muted-foreground text-[11px] font-medium">
                    {p.position === i + 1 ? (
                      "stays"
                    ) : (
                      <>
                        was{" "}
                        <span className="text-foreground font-semibold">
                          {p.position}
                        </span>
                      </>
                    )}
                  </span>
                </LineupTile>
              ))}
            </LineupRow>
          </>
        )}

        {draft && (
          <VersionMaker
            name={draft.name}
            nextName={draft.nextName}
            existing={draft.existing}
            initial={suggested
              .filter((p) => p.keepOrCut !== "cut")
              .flatMap(asDraft)}
            others={now.flatMap(asDraft)}
            bioLabel={draft.bioLabel}
            promptCount={draft.promptCount}
            saving={draft.saving}
            onSave={(d) => draft.onSave(d, draft.rewriteIndex)}
            onSelect={(contentId) => {
              const i = now.findIndex((p) => p.contentId === contentId);
              if (i >= 0) setSelected(i);
            }}
          />
        )}
      </div>

      {current && (
        <PhotoDetail
          key={current.contentId ?? selected}
          photo={current}
          index={now.indexOf(current)}
          total={now.length}
          onStep={(step) =>
            setSelected((i) => (i + step + now.length) % now.length)
          }
          columnId={columnId}
          lens={lens}
          onReplace={onReplacePhoto}
          comparisonId={comparisonId}
          appName={appName}
          onMove={onMovePhoto}
          isMoving={isMovingPhoto}
        />
      )}
    </section>
  );
}

function LineupRow({
  label,
  sub,
  children,
}: {
  label: string;
  sub: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-2">
      <p className="text-sm font-semibold">
        {label}{" "}
        <span className="text-muted-foreground font-normal">· {sub}</span>
      </p>
      <div className="grid grid-cols-5 gap-2 sm:grid-cols-[repeat(auto-fill,minmax(84px,1fr))] sm:gap-2.5">
        {children}
      </div>
    </div>
  );
}

function LineupTile({
  photo,
  slot,
  selected,
  moved,
  onSelect,
  children,
}: {
  photo: RoastPhoto;
  slot: number;
  selected: boolean;
  moved?: boolean;
  onSelect: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className="flex min-w-0 flex-col items-center gap-1.5"
    >
      <span
        className={cn(
          "bg-muted ring-offset-background relative block aspect-[2/3] w-full overflow-hidden rounded-lg",
          moved && "ring-2 ring-blue-600 ring-offset-2",
          selected && "ring-foreground ring-2 ring-offset-2",
        )}
      >
        {photo.url && (
          <Image
            src={photo.url}
            alt={`Photo ${slot}`}
            fill
            sizes="120px"
            className={cn(
              "object-cover",
              photo.keepOrCut === "maybe" && "opacity-60",
              photo.keepOrCut === "cut" && "opacity-35",
            )}
            style={cropStyle(photo.crop)}
          />
        )}
        <span className="absolute top-1.5 left-1.5 rounded-md bg-black/55 px-1.5 font-mono text-[11px] leading-[18px] font-semibold text-white">
          {slot}
        </span>
      </span>
      {children}
    </button>
  );
}

function PhotoDetail({
  photo,
  index,
  total,
  onStep,
  columnId,
  lens,
  onReplace,
  comparisonId,
  appName,
  onMove,
  isMoving,
}: {
  photo: RoastPhoto;
  index: number;
  total: number;
  onStep: (step: 1 | -1) => void;
  comparisonId: string;
  appName: string;
  onMove?: (contentId: string, slot: number) => void;
  isMoving?: boolean;
  columnId: string;
  lens: ProfileRoastLensKey;
  onReplace: (photo: RoastPhoto) => void;
}) {
  const domain = useDomain();
  const queryClient = useQueryClient();
  const [lookAgainOpen, setLookAgainOpen] = useState(false);
  const [steer, setSteer] = useState("");

  const reroast = useMutation(
    domain.roast.reroastPhoto.mutationOptions({
      onSuccess: (updated) => {
        onReplace(updated);
        setSteer("");
        setLookAgainOpen(false);
        toast.success("Took another look");
      },
      onError: (error) =>
        toast.error(error.message || "Couldn't redo this photo"),
    }),
  );

  const submitLookAgain = () => {
    if (!steer.trim() || !photo.contentId) return;
    reroast.mutate({
      columnId,
      contentId: photo.contentId,
      steer: steer.trim(),
      lens,
    });
  };

  const busy = reroast.isPending;
  // Suggestions already taken drop away: the photo is in that slot, or the
  // app already shows that crop.
  const showMove =
    Boolean(onMove && photo.moveTo) && photo.position !== photo.moveTo;
  const cropApplied =
    JSON.stringify(photo.crop) === JSON.stringify(photo.suggestedCrop);
  const showCrop = Boolean(photo.suggestedCrop) && !cropApplied;
  // What a download draws: the crop the app shows, else the suggestion.
  const downloadCrop = photo.crop ?? photo.suggestedCrop;
  const [downloading, setDownloading] = useState(false);
  // The cropper, opened on the app's crop, else the roast's suggestion.
  const [cropOpen, setCropOpen] = useState(false);
  const [draftCrop, setDraftCrop] = useState<PhotoCrop | null>(null);

  const applyCrop = useMutation(
    domain.profileCompare.updateContent.mutationOptions({
      onSuccess: () => {
        toast.success("Crop applied");
        void queryClient.invalidateQueries({
          queryKey: domain.roast.getProfileRoast.key(),
        });
        void queryClient.invalidateQueries(
          domain.profileCompare.get.queryOptions({
            input: { id: comparisonId },
          }),
        );
      },
      onError: (error) => toast.error(error.message || "Couldn't crop it"),
    }),
  );

  const download = () => {
    if (!photo.url) return;
    setDownloading(true);
    downloadCroppedPhoto(
      photo.url,
      downloadCrop ?? null,
      `${appName.toLowerCase()}-photo-${photo.position ?? index + 1}.jpg`,
    )
      .catch((error: unknown) =>
        toast.error(
          error instanceof Error
            ? error.message
            : "The photo could not be saved",
        ),
      )
      .finally(() => setDownloading(false));
  };

  return (
    <>
      <div
        className={cn(
          "bg-card grid gap-5 rounded-2xl border p-4 transition-opacity sm:grid-cols-[180px_minmax(0,1fr)] sm:p-5",
          busy && "opacity-60",
        )}
      >
        <div className="bg-muted relative aspect-[2/3] w-full max-w-[180px] overflow-hidden rounded-xl">
          {photo.url && (
            <Image
              src={photo.url}
              alt={`Photo ${photo.position ?? index + 1}`}
              fill
              sizes="180px"
              className="object-cover"
              style={cropStyle(photo.crop)}
            />
          )}
        </div>
        <div className="flex min-w-0 flex-col">
          <div className="flex items-center justify-between gap-2">
            <Badge
              className={cn(
                "border-0 capitalize",
                KEEP_CUT_STYLES[photo.keepOrCut],
              )}
            >
              {photo.keepOrCut}
            </Badge>
            {total > 1 && (
              <div className="text-muted-foreground flex items-center gap-1 text-xs">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Previous photo"
                  onClick={() => onStep(-1)}
                >
                  <ChevronLeft className="size-4" />
                </Button>
                Photo {index + 1} of {total}
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Next photo"
                  onClick={() => onStep(1)}
                >
                  <ChevronRight className="size-4" />
                </Button>
              </div>
            )}
          </div>
          <p className="mt-2 text-xl font-semibold">{photo.title}</p>
          <p className="mt-1.5 text-[15px] leading-relaxed">{photo.body}</p>

          {photo.caption && (
            <div className="bg-muted/60 mt-4 space-y-2 rounded-xl p-3 text-sm">
              <p className="text-muted-foreground leading-relaxed">
                <span className="text-foreground font-medium">
                  What the AI saw:
                </span>{" "}
                {photo.caption}
              </p>
              {/* Correct a misread or point the AI at something. */}
              {photo.contentId && lookAgainOpen && (
                <div className="flex items-center gap-2">
                  <Input
                    autoFocus
                    value={steer}
                    onChange={(e) => setSteer(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        submitLookAgain();
                      }
                      if (e.key === "Escape") setLookAgainOpen(false);
                    }}
                    maxLength={500}
                    placeholder={`Correct it, e.g. "that's a shaka sign, not a wine glass"`}
                    className="bg-background h-8 text-sm"
                    disabled={busy}
                  />
                  <Button
                    size="sm"
                    className="shrink-0"
                    onClick={submitLookAgain}
                    disabled={!steer.trim() || busy}
                  >
                    {busy ? (
                      <Spinner className="size-3.5" />
                    ) : (
                      <RefreshCw className="size-3.5" />
                    )}
                    Redo
                  </Button>
                </div>
              )}
            </div>
          )}

          {photo.contentId && (
            <div className="mt-4 flex flex-wrap gap-1.5">
              {showMove && photo.moveTo && (
                <Button
                  size="sm"
                  disabled={isMoving}
                  onClick={() => onMove?.(photo.contentId!, photo.moveTo!)}
                >
                  <ArrowUpToLine className="size-3.5" />
                  Move to photo {photo.moveTo}
                </Button>
              )}
              {showCrop && photo.suggestedCrop && (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={applyCrop.isPending}
                  onClick={() =>
                    applyCrop.mutate({
                      contentId: photo.contentId!,
                      crop: photo.suggestedCrop,
                    })
                  }
                >
                  {applyCrop.isPending ? (
                    <Spinner className="size-3.5" />
                  ) : (
                    <Crop className="size-3.5" />
                  )}
                  Apply crop
                </Button>
              )}
              {photo.url && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setDraftCrop(photo.crop ?? photo.suggestedCrop ?? null);
                    setCropOpen(true);
                  }}
                >
                  <Crop className="size-3.5" />
                  Crop
                </Button>
              )}
              {downloadCrop && photo.url && (
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={downloading}
                  onClick={download}
                >
                  {downloading ? (
                    <Spinner className="size-3.5" />
                  ) : (
                    <Download className="size-3.5" />
                  )}
                  Download
                </Button>
              )}
              {!lookAgainOpen && (
                <Button
                  variant="ghost"
                  size="sm"
                  title="Correct what the AI saw and redo this photo's verdict"
                  onClick={() => setLookAgainOpen(true)}
                >
                  <Search className="size-3.5" />
                  Look again
                </Button>
              )}
            </div>
          )}
        </div>
      </div>
      {photo.url && photo.contentId && (
        <SimpleDialog
          title="Crop photo"
          description={`How ${appName} shows this photo`}
          open={cropOpen}
          onOpenChange={setCropOpen}
          footer={
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setCropOpen(false)}>
                Cancel
              </Button>
              <Button
                disabled={applyCrop.isPending}
                onClick={() =>
                  applyCrop.mutate(
                    { contentId: photo.contentId!, crop: draftCrop },
                    { onSuccess: () => setCropOpen(false) },
                  )
                }
              >
                {applyCrop.isPending && <Spinner className="size-4" />}
                Save crop
              </Button>
            </div>
          }
        >
          <PhotoCropper
            url={photo.url}
            crop={draftCrop}
            onChange={setDraftCrop}
            appName={appName}
          />
        </SimpleDialog>
      )}
    </>
  );
}

/** A suggested rewrite, with a copy button. */
function Rewrite({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    void navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  return (
    <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 dark:border-emerald-900/50 dark:bg-emerald-950/30">
      <p className="min-w-0 flex-1 text-sm leading-relaxed">{text}</p>
      <Button size="xs" variant="ghost" className="shrink-0" onClick={copy}>
        {copied ? (
          <Check className="size-3.5" />
        ) : (
          <Copy className="size-3.5" />
        )}
        {copied ? "Copied" : "Copy"}
      </Button>
    </div>
  );
}

function PromptsCard({ prompts }: { prompts: Roast["prompts"] }) {
  return (
    <section className="bg-card rounded-2xl border p-5">
      <h3 className="text-base font-semibold">Prompts</h3>
      <div className="divide-y">
        {prompts.map((p, i) => (
          <div key={p.contentId ?? i} className="space-y-3 py-4 last:pb-0">
            <div className="min-w-0">
              {p.prompt && (
                <p className="text-muted-foreground font-mono text-[11px] tracking-wider uppercase">
                  {p.prompt}
                </p>
              )}
              {p.answer && (
                <p className="mt-1 text-sm leading-relaxed">{p.answer}</p>
              )}
              <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
                {p.roast}
              </p>
            </div>
            {p.rewrite && <Rewrite text={p.rewrite} />}
          </div>
        ))}
      </div>
    </section>
  );
}

function BioCard({
  bio,
  selected,
  onSelect,
}: {
  bio: NonNullable<Roast["bio"]>;
  selected: number;
  onSelect: (index: number) => void;
}) {
  const rewrite = bio.rewrites[selected] ?? bio.rewrites[0];
  return (
    <section className="bg-card space-y-3 rounded-2xl border p-5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-base font-semibold">Bio</h3>
        {bio.rewrites.length > 1 && (
          <div className="flex gap-1">
            {bio.rewrites.map((r, i) => (
              <Button
                key={r.label}
                size="xs"
                variant={selected === i ? "default" : "ghost"}
                onClick={() => onSelect(i)}
              >
                {r.label}
              </Button>
            ))}
          </div>
        )}
      </div>
      {bio.text && <p className="text-sm leading-relaxed">{bio.text}</p>}
      <p className="text-muted-foreground text-sm leading-relaxed">
        {bio.roast}
      </p>
      {rewrite && <Rewrite text={rewrite.text} />}
    </section>
  );
}

function RoastUpgradeCard({ onUpgrade }: { onUpgrade: () => void }) {
  return (
    <div className="border-primary/25 space-y-4 rounded-2xl border bg-gradient-to-br from-rose-50 to-white p-6 text-center dark:from-rose-950/30 dark:to-transparent">
      <div className="bg-brand-100 mx-auto flex h-12 w-12 items-center justify-center rounded-full">
        <Flame className="text-primary h-6 w-6" />
      </div>
      <div className="space-y-1">
        <h3 className="text-lg font-bold">AI Roast is a SwipeStats+ feature</h3>
        <p className="text-muted-foreground mx-auto max-w-sm text-sm">
          A brutally honest, data-driven roast of this profile - photo-by-photo
          verdicts, a sharper bio, and one-tap fixes.
        </p>
      </div>
      <Button
        className="bg-primary hover:bg-primary text-white"
        onClick={onUpgrade}
      >
        <Sparkles className="mr-2 h-4 w-4" />
        Upgrade to unlock 🔥
      </Button>
    </div>
  );
}

function ApplyCard({
  columnId,
  comparisonId,
  lens,
  rewriteIndex,
  onApplied,
}: {
  columnId: string;
  comparisonId: string;
  lens: ProfileRoastLensKey;
  rewriteIndex?: number;
  onApplied: () => void;
}) {
  const domain = useDomain();
  const queryClient = useQueryClient();

  const apply = useMutation(
    domain.roast.applyRoast.mutationOptions({
      onSuccess: (_res, variables) => {
        toast.success(
          variables.mode === "newVersion"
            ? "Created an improved version"
            : "Profile updated",
        );
        void queryClient.invalidateQueries(
          domain.profileCompare.get.queryOptions({
            input: { id: comparisonId },
          }),
        );
        onApplied();
      },
      onError: (error) =>
        toast.error(error.message || "Couldn't apply changes"),
    }),
  );

  return (
    <section className="border-primary/25 bg-brand-50/60 rounded-2xl border p-4">
      <p className="font-semibold">Like the notes? Let&apos;s fix it.</p>
      <p className="text-muted-foreground mt-1 text-sm">
        Spin up an improved version with the photo order, bio and prompt
        rewrites applied. Your current profile stays untouched.
      </p>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <Button
          className="bg-primary hover:bg-primary flex-1 text-white"
          disabled={apply.isPending}
          onClick={() =>
            apply.mutate({ columnId, mode: "newVersion", rewriteIndex, lens })
          }
        >
          {apply.isPending && apply.variables?.mode === "newVersion" ? (
            <Spinner className="mr-2 h-4 w-4" />
          ) : (
            <Sparkles className="mr-2 h-4 w-4" />
          )}
          Create improved version
        </Button>
        <Button
          variant="outline"
          className="flex-1"
          disabled={apply.isPending}
          onClick={() =>
            apply.mutate({ columnId, mode: "inPlace", rewriteIndex, lens })
          }
        >
          Update this profile
        </Button>
      </div>
      <p className="text-muted-foreground mt-2 text-xs">
        Nothing changes until you confirm.
      </p>
    </section>
  );
}
