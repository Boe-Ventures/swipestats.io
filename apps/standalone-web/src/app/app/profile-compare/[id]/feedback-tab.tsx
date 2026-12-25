"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { ORPCError } from "@orpc/client";
import { Check, Flame, Plus, Sparkles } from "lucide-react";
import { useAskSwipeStats } from "@/components/assistant/InsightsChatShell";
import {
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { cn } from "@/components/ui/lib/utils";
import { SwipeStatsMark } from "@/components/ui/SwipeStatsMark";
import { toast } from "@/components/ui/toast";
import { TONES, type Tone } from "@/components/roast/tones.client";
import { useUpgrade } from "@/contexts/UpgradeContext";
import { useDomain, useDomainClient } from "@/domain/react";
import type { RouterOutputs } from "@/domain/react";
import { useSubscription } from "@/hooks/useSubscription";
import {
  DEFAULT_PROFILE_ROAST_LENS,
  PROFILE_ROAST_LENS_KEYS,
  PROFILE_ROAST_LENSES,
  type ProfileRoastLensKey,
} from "@/lib/ai/profile-roast-lenses";
import { getProviderConfig, maxPhotosFor } from "./provider-config";
import { ProviderIconChip } from "./provider-icon-chip";
import { ProfileRoastResult, RoastLoadingState } from "./roast-profile-dialog";
import { cropStyle } from "@/lib/photo-crop";
import { Spinner } from "@/components/ui/spinner";

type Comparison = RouterOutputs["profileCompare"]["get"];
type Column = Comparison["columns"][number];
type Roast = NonNullable<RouterOutputs["roast"]["getProfileRoast"]>;

interface FeedbackTabProps {
  comparison: Comparison;
  /** Leave the tab: Edit to add content, Preview to see the result. */
  onView: (view: "edit" | "preview") => void;
  /** The profile on screen, or undefined for "all", for the chat. */
  onScope?: (columnId: string | undefined) => void;
}

/** Out of AI uses needs its own message; any other failure can be retried. */
const showRoastError = (error: unknown) =>
  toast.error(
    error instanceof ORPCError && error.code === "TOO_MANY_REQUESTS"
      ? error.message
      : "The roast failed. Try again.",
  );

const nameOf = (c: Column) => c.title || getProviderConfig(c.dataProvider).name;

const photosOf = (c: Column) =>
  c.content.flatMap((x) =>
    x.type === "photo" && x.attachment
      ? [{ ...x, attachment: x.attachment }]
      : [],
  );

const promptCountOf = (c: Column) =>
  c.content.filter((x) => x.type === "prompt").length;

/** What a roast reads on this profile, as data: "9 photos · 3 prompts · Bio". */
function contentLine(c: Column) {
  const photos = photosOf(c).length;
  const prompts = promptCountOf(c);
  const parts = [
    `${photos} ${photos === 1 ? "photo" : "photos"}`,
    `${prompts} ${prompts === 1 ? "prompt" : "prompts"}`,
  ];
  if (!getProviderConfig(c.dataProvider).noBio) {
    parts.push(c.bio ? "Bio" : "No bio");
  }
  return parts.join(" · ");
}

/** The roast needs at least one photo or prompt. */
const canRoast = (c: Column) => photosOf(c).length > 0 || promptCountOf(c) > 0;

/** Creator lenses speak in their own voice; only ours has a heat dial. */
const CREATOR_TONE: Tone = "mild";

/** Thumbnails on a profile card; the roast itself reads every photo. */
const STRIP_PHOTOS = 9;

/** What the setup dialog will roast. */
type SetupTarget = { kind: "life" } | { kind: "profile"; column: Column };

/**
 * The Feedback tab: roast one profile, try the fixes on a copy, and bring
 * the winner to the other apps. With two or more profiles, "All profiles"
 * roasts the whole dating life at once.
 */
export function FeedbackTab({ comparison, onView, onScope }: FeedbackTabProps) {
  const { columns } = comparison;
  // One profile's column ID, or "all". Opens on the first profile.
  const [scope, setScope] = useState(() => columns[0]?.id ?? "all");
  useEffect(
    () => onScope?.(scope === "all" ? undefined : scope),
    [scope, onScope],
  );
  // The dating-life roast's roaster; each profile keeps its own below.
  const [lens, setLens] = useState<ProfileRoastLensKey>(
    DEFAULT_PROFILE_ROAST_LENS,
  );
  // The roaster shown per profile, by column ID, once picked in this visit.
  const [lensBy, setLensBy] = useState<Record<string, ProfileRoastLensKey>>({});
  const [tone, setTone] = useState<Tone>("mild");
  // Profiles with a roast in flight, by column ID.
  const [roasting, setRoasting] = useState<string[]>([]);
  const [setup, setSetup] = useState<SetupTarget | null>(null);

  const domain = useDomain();
  const client = useDomainClient();
  const queryClient = useQueryClient();
  const { effectiveTier } = useSubscription();
  const isPaid = effectiveTier === "PLUS" || effectiveTier === "ELITE";

  // A profile shows the roaster picked here, else its latest roast.
  const lensOf = (c: Column): ProfileRoastLensKey =>
    lensBy[c.id] ?? c.roastStatus.lens ?? DEFAULT_PROFILE_ROAST_LENS;
  const setLensOf = (columnId: string, next: ProfileRoastLensKey) =>
    setLensBy((prev) => ({ ...prev, [columnId]: next }));

  const roastOptions = (columnId: string, roastLens: ProfileRoastLensKey) =>
    domain.roast.getProfileRoast.queryOptions({
      input: { columnId, lens: roastLens },
    });
  const roastQueries = useQueries({
    queries: columns.map((c) => ({
      ...roastOptions(c.id, lensOf(c)),
      refetchOnWindowFocus: false,
    })),
  });
  const roastOf = (columnId: string) =>
    roastQueries[columns.findIndex((c) => c.id === columnId)]?.data ??
    undefined;
  const loading = roastQueries.some((q) => q.isLoading);

  const lifeOptions = (lifeLens = lens) =>
    domain.roast.getDatingLifeRoast.queryOptions({
      input: { comparisonId: comparison.id, lens: lifeLens },
    });
  const life = useQuery({ ...lifeOptions(), refetchOnWindowFocus: false });
  const runLife = useMutation({
    mutationFn: (run: { lens: ProfileRoastLensKey; tone: Tone }) =>
      client.roast.roastDatingLife({ comparisonId: comparison.id, ...run }),
    onSuccess: (data, run) =>
      queryClient.setQueryData(lifeOptions(run.lens).queryKey, data),
    onError: showRoastError,
  });

  const runRoast = async (
    target: Column,
    run: { lens: ProfileRoastLensKey; tone: Tone },
  ) => {
    setRoasting((prev) => [...prev, target.id]);
    setLensOf(target.id, run.lens);
    try {
      await client.roast.roastProfile({ columnId: target.id, ...run });
      await queryClient.invalidateQueries(roastOptions(target.id, run.lens));
      void queryClient.invalidateQueries(
        domain.profileCompare.get.queryOptions({
          input: { id: comparison.id },
        }),
      );
    } catch (error) {
      showRoastError(error);
    } finally {
      setRoasting((prev) => prev.filter((id) => id !== target.id));
    }
  };

  // The dialog's picks become the roaster and heat, then the roast runs.
  const start = (run: { lens: ProfileRoastLensKey; tone: Tone }) => {
    const target = setup;
    setSetup(null);
    if (target?.kind === "life") setLens(run.lens);
    setTone(run.tone);
    const sent = {
      lens: run.lens,
      tone: run.lens === DEFAULT_PROFILE_ROAST_LENS ? run.tone : CREATOR_TONE,
    };
    if (target?.kind === "life") runLife.mutate(sent);
    if (target?.kind === "profile") void runRoast(target.column, sent);
  };

  if (columns.length === 0) {
    return (
      <div className="border-muted-foreground/25 flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed px-6 py-14 text-center">
        <p className="text-lg font-semibold">Add a profile to get feedback</p>
        <Button onClick={() => onView("edit")}>Go to Edit</Button>
      </div>
    );
  }

  const many = columns.length > 1;
  const column =
    scope === "all" && many
      ? undefined
      : (columns.find((c) => c.id === scope) ?? columns[0]);
  const pickerFor = (c: Column | undefined): Picker => ({
    lens: c ? lensOf(c) : lens,
    onLens: c ? (next) => setLensOf(c.id, next) : setLens,
    tone,
    onTone: setTone,
  });
  const setupProfile = (c: Column) => setSetup({ kind: "profile", column: c });

  return (
    <div className="space-y-6">
      {/* One profile, or all of them (last, and only with two or more) */}
      {many && (
        <div className="flex flex-wrap items-center gap-2">
          {columns.map((c) => (
            <ScopePill
              key={c.id}
              on={c.id === column?.id}
              onClick={() => {
                setScope(c.id);
              }}
            >
              <ProviderIconChip
                config={getProviderConfig(c.dataProvider)}
                className="-ml-2.5 size-6 rounded-full"
              />
              {nameOf(c)}
            </ScopePill>
          ))}
          <ScopePill on={!column} onClick={() => setScope("all")}>
            All profiles
          </ScopePill>
        </div>
      )}

      {column ? (
        <OneProfile
          column={column}
          columns={columns}
          comparisonId={comparison.id}
          roast={roastOf(column.id)}
          loading={loading}
          roasting={roasting.includes(column.id)}
          picker={pickerFor(column)}
          onOpenProfile={(id) => {
            setScope(id);
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
          onRoast={() => setupProfile(column)}
          onView={onView}
        />
      ) : (
        <div className="space-y-8">
          <DatingLifeCard
            columns={columns}
            roast={life.data ?? null}
            loading={life.isLoading}
            running={runLife.isPending}
            lens={lens}
            roastOf={roastOf}
            onSetup={() => setSetup({ kind: "life" })}
            onRoastProfile={setupProfile}
            onOpenProfile={setScope}
          />

          <section className="space-y-3">
            <h2 className="text-lg font-semibold">Each profile</h2>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {columns.map((c) => (
                <ProfileFeedbackCard
                  key={c.id}
                  column={c}
                  roast={roastOf(c.id)}
                  roasting={roasting.includes(c.id)}
                  onRoast={() => setupProfile(c)}
                  onOpen={() => setScope(c.id)}
                />
              ))}
            </div>
          </section>
        </div>
      )}

      {setup && (
        <RoastSetupDialog
          key={setup.kind === "life" ? "life" : setup.column.id}
          target={setup}
          picker={pickerFor(
            setup.kind === "profile" ? setup.column : undefined,
          )}
          isPaid={isPaid}
          onClose={() => setSetup(null)}
          onStart={start}
        />
      )}
    </div>
  );
}

/**
 * Roast setup, shared by the dating-life roast and the single-profile roast:
 * who roasts (with room to say what each creator looks for) and how hard.
 * Picks are a draft until Start, so browsing roasters leaves the page alone.
 */
function RoastSetupDialog({
  target,
  picker,
  isPaid,
  onClose,
  onStart,
}: {
  target: SetupTarget;
  picker: Picker;
  isPaid: boolean;
  onClose: () => void;
  onStart: (run: { lens: ProfileRoastLensKey; tone: Tone }) => void;
}) {
  const [lens, setLens] = useState(picker.lens);
  const [tone, setTone] = useState(picker.tone);
  const { openUpgradeModal } = useUpgrade();
  const name = target.kind === "profile" ? nameOf(target.column) : null;
  const creator = lens !== DEFAULT_PROFILE_ROAST_LENS;

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      size="xl"
      title={name ? `Roast ${name}` : "Roast your dating life"}
      description={
        target.kind === "profile"
          ? `Reads ${contentLine(target.column)}. About 20 seconds.`
          : "Reads every photo and prompt on every profile at once. About 20 seconds."
      }
      footer={
        <div className="flex flex-wrap items-center justify-end gap-3">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            size="lg"
            onClick={() => {
              if (!isPaid) {
                onClose();
                openUpgradeModal({ feature: "aiRoast" });
                return;
              }
              onStart({ lens, tone });
            }}
          >
            <Flame className="size-4" />
            {!isPaid
              ? "Unlock roasts with SwipeStats+"
              : name
                ? `Roast ${name}`
                : "Roast my dating life"}
          </Button>
        </div>
      }
    >
      <div className="space-y-6">
        <div className="space-y-3">
          <Eyebrow>Who roasts</Eyebrow>
          <RoasterGrid lens={lens} onLens={setLens} />
        </div>
        <div className="space-y-2.5">
          <Eyebrow>How hard</Eyebrow>
          {creator ? (
            <p className="text-muted-foreground text-sm">
              {PROFILE_ROAST_LENSES[lens].creatorName} roasts in their own
              voice.
            </p>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <HeatSwitch tone={tone} onTone={setTone} />
              <span className="text-muted-foreground text-sm">
                {TONES.find((t) => t.key === tone)?.blurb}
              </span>
            </div>
          )}
        </div>
      </div>
    </Dialog>
  );
}

type DatingLifeRoast = NonNullable<
  RouterOutputs["roast"]["getDatingLifeRoast"]
>;

/**
 * The roast across every profile: a verdict on the person, their strongest
 * photos, their best version and the profile to fix first. Setup lives in
 * the dialog, so the card is the button before a roast and the result after.
 */
function DatingLifeCard({
  columns,
  roast,
  loading,
  running,
  lens,
  roastOf,
  onSetup,
  onRoastProfile,
  onOpenProfile,
}: {
  columns: Column[];
  roast: DatingLifeRoast | null;
  loading: boolean;
  running: boolean;
  lens: ProfileRoastLensKey;
  roastOf: (columnId: string) => Roast | null | undefined;
  onSetup: () => void;
  onRoastProfile: (column: Column) => void;
  onOpenProfile: (columnId: string) => void;
}) {
  const roastable = columns.filter(canRoast);
  const columnById = new Map(columns.map((c) => [c.id, c]));
  const best = roast?.bestProfile
    ? columnById.get(roast.bestProfile.columnId)
    : undefined;
  const fixFirst = roast?.fixFirst
    ? columnById.get(roast.fixFirst.columnId)
    : undefined;

  const verdict = (
    <div
      className={cn(
        "bg-ink flex flex-col gap-4 rounded-2xl p-5 text-white",
        running && "animate-pulse",
      )}
    >
      <Eyebrow className="text-muted-foreground/70">
        {roast ? roast.you.tagline : "The verdict"}
      </Eyebrow>
      {roast ? (
        <>
          <p className="font-serif text-2xl leading-snug italic">
            {roast.you.headline}
          </p>
          <p className="text-muted-foreground/50 text-sm leading-relaxed">
            {roast.you.verdict}
          </p>
        </>
      ) : (
        <>
          <span className="block h-5 w-11/12 rounded-full bg-white/15" />
          <span className="block h-2.5 w-4/5 rounded-full bg-white/15" />
          <span className="block h-2.5 w-3/5 rounded-full bg-white/15" />
        </>
      )}

      <Eyebrow className="text-muted-foreground/70">
        Your strongest photos
      </Eyebrow>
      <div className="grid grid-cols-5 gap-1.5">
        {roast
          ? roast.strongestPhotos.map((p) => (
              <div
                key={p.contentId}
                title={p.why}
                className="relative aspect-[2/3] overflow-hidden rounded-lg"
              >
                <Image
                  src={p.url}
                  alt={p.why}
                  fill
                  sizes="96px"
                  style={cropStyle(p.crop)}
                  className="object-cover"
                />
              </div>
            ))
          : Array.from({ length: 5 }, (_, i) => (
              <div
                key={i}
                className="aspect-[2/3] rounded-lg border border-dashed border-white/15"
              />
            ))}
      </div>

      {roast && best && (
        <p className="text-muted-foreground/70 border-t border-white/10 pt-3 text-xs">
          Best version: {nameOf(best)}. {roast.bestProfile?.why}
        </p>
      )}
    </div>
  );

  if (!roast) {
    return (
      <section className="bg-card grid items-center gap-x-10 gap-y-8 rounded-2xl border p-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:p-8">
        <div className="flex flex-col items-start gap-5">
          <h2 className="text-[28px] leading-[34px] font-bold tracking-[-0.02em]">
            Roast your dating life
          </h2>
          <p className="text-muted-foreground text-[15px] leading-relaxed">
            One read on you, across every profile: who you come across as, which
            photos carry you, and which profile to fix first. Funny enough to
            share.
          </p>
          <Button
            size="lg"
            disabled={loading || running || roastable.length === 0}
            onClick={onSetup}
          >
            {running ? (
              <Spinner className="size-4" />
            ) : (
              <Flame className="size-4" />
            )}
            {running ? "Roasting" : "Roast my dating life"}
          </Button>
          {roastable.length === 0 && (
            <p className="text-muted-foreground text-xs">
              Add photos or prompts to a profile first.
            </p>
          )}
        </div>
        {verdict}
      </section>
    );
  }

  return (
    <section className="bg-card space-y-5 rounded-2xl border p-6 lg:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <h2 className="text-2xl font-bold tracking-[-0.02em]">
            Your dating life
          </h2>
          <span className="text-muted-foreground flex items-center gap-1.5 text-sm">
            <LensMark lensKey={lens} />
            {PROFILE_ROAST_LENSES[lens].creatorName}
          </span>
        </div>
        <Button variant="outline" disabled={running} onClick={onSetup}>
          {running ? (
            <Spinner className="size-4" />
          ) : (
            <Flame className="size-4" />
          )}
          {running ? "Roasting" : "Roast it again"}
        </Button>
      </div>

      <div className="grid items-start gap-x-8 gap-y-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        {verdict}

        <div className="space-y-6">
          {fixFirst && roast.fixFirst && (
            <div className="border-primary/25 bg-brand-50 space-y-3 rounded-xl border p-4">
              <Eyebrow>Fix this first</Eyebrow>
              <div className="flex items-start gap-3">
                <ProviderIconChip
                  config={getProviderConfig(fixFirst.dataProvider)}
                  className="size-8 shrink-0 rounded-full"
                />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{nameOf(fixFirst)}</p>
                  <p className="text-muted-foreground text-sm">
                    {roast.fixFirst.why}
                  </p>
                </div>
              </div>
              {roastOf(fixFirst.id) ? (
                <Button size="sm" onClick={() => onOpenProfile(fixFirst.id)}>
                  Open {nameOf(fixFirst)}
                </Button>
              ) : (
                <Button size="sm" onClick={() => onRoastProfile(fixFirst)}>
                  <Flame className="size-4" />
                  Roast {nameOf(fixFirst)}
                </Button>
              )}
            </div>
          )}

          {roast.differences.length > 0 && (
            <div className="space-y-2">
              <Eyebrow>Where your profiles disagree</Eyebrow>
              <ul className="space-y-1.5 text-sm">
                {roast.differences.map((d) => (
                  <li key={d}>{d}</li>
                ))}
              </ul>
            </div>
          )}
          {roast.fixes.length > 0 && (
            <div className="space-y-2">
              <Eyebrow>Fix everywhere</Eyebrow>
              <ol className="space-y-2 text-sm">
                {roast.fixes.map((f, i) => (
                  <li key={f.title} className="flex gap-2.5">
                    <span className="bg-muted grid size-5 shrink-0 place-items-center rounded-full font-mono text-[11px] font-semibold">
                      {i + 1}
                    </span>
                    <span>
                      <span className="font-medium">{f.title}</span>
                      {f.detail && (
                        <span className="text-muted-foreground block text-xs">
                          {f.detail}
                        </span>
                      )}
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function HeatSwitch({
  tone,
  onTone,
}: {
  tone: Tone;
  onTone: (tone: Tone) => void;
}) {
  return (
    <div className="bg-muted inline-flex gap-0.5 rounded-xl p-1">
      {TONES.map((t) => (
        <button
          key={t.key}
          type="button"
          aria-pressed={t.key === tone}
          onClick={() => onTone(t.key)}
          className={cn(
            "flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors",
            t.key === tone
              ? "bg-background text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          <span aria-hidden>{t.emoji}</span>
          {t.label}
        </button>
      ))}
    </div>
  );
}

function ProfileFeedbackCard({
  column,
  roast,
  roasting,
  onRoast,
  onOpen,
}: {
  column: Column;
  roast: Roast | null | undefined;
  roasting: boolean;
  onRoast: () => void;
  onOpen: () => void;
}) {
  const all = photosOf(column);
  const slots = Math.min(STRIP_PHOTOS, maxPhotosFor(column.dataProvider));
  const shown = all.slice(0, STRIP_PHOTOS);
  const extra = all.length - shown.length;
  const firstPrompt = column.content.find((x) => x.type === "prompt");
  const line = roast
    ? { label: roast.overall.tagline, text: roast.overall.headline }
    : column.bio
      ? { label: "Bio", text: column.bio }
      : firstPrompt
        ? {
            label: firstPrompt.prompt ?? "Prompt",
            text: firstPrompt.answer ?? "",
          }
        : null;

  return (
    <section className="bg-card flex flex-col gap-3 rounded-2xl border p-4">
      <div className="flex items-center gap-2.5">
        <ProviderIconChip
          config={getProviderConfig(column.dataProvider)}
          done={Boolean(column.completedAt)}
          className="size-7 rounded-full"
        />
        <p className="min-w-0 flex-1 truncate text-sm font-semibold">
          {nameOf(column)}
        </p>
        <p className="text-muted-foreground shrink-0 font-mono text-[11px]">
          {contentLine(column)}
        </p>
      </div>

      <div className="grid grid-cols-9 gap-1">
        {Array.from({ length: Math.max(slots, shown.length) }, (_, i) => {
          const p = shown[i];
          if (!p) {
            return (
              <div
                key={`slot-${i}`}
                className="bg-muted/50 aspect-[2/3] rounded border border-dashed"
              />
            );
          }
          return (
            <div
              key={p.id}
              className="relative aspect-[2/3] overflow-hidden rounded"
            >
              <Image
                src={p.attachment.url}
                alt={p.caption || `Photo ${i + 1}`}
                fill
                sizes="48px"
                style={cropStyle(p.crop)}
                className={cn("object-cover", roasting && "animate-pulse")}
              />
              {extra > 0 && i === shown.length - 1 && (
                <span className="absolute inset-0 grid place-items-center bg-black/55 text-[11px] font-semibold text-white">
                  +{extra}
                </span>
              )}
            </div>
          );
        })}
      </div>

      {line && (
        <p className="text-muted-foreground truncate text-[13px]">
          <span className="text-foreground font-medium">{line.label}:</span>{" "}
          {line.text}
        </p>
      )}

      <div className="mt-auto flex items-center justify-between gap-2 border-t pt-3">
        <span className="text-muted-foreground text-xs">
          {roasting ? (
            <span className="inline-flex items-center gap-1.5">
              <Spinner className="size-3" />
              Roasting
            </span>
          ) : roast ? (
            "Roasted"
          ) : canRoast(column) ? (
            "No feedback yet"
          ) : (
            "Add photos or prompts first"
          )}
        </span>
        <span className="flex items-center gap-1.5">
          <Button size="sm" variant="ghost" onClick={onOpen}>
            Open
          </Button>
          {!roast && canRoast(column) && (
            <Button
              size="sm"
              variant="outline"
              disabled={roasting}
              onClick={onRoast}
            >
              Roast {nameOf(column)}
            </Button>
          )}
        </span>
      </div>
    </section>
  );
}

function OneProfile({
  column,
  columns,
  comparisonId,
  roast,
  loading,
  roasting,
  picker,
  onOpenProfile,
  onRoast,
  onView,
}: {
  column: Column;
  columns: Column[];
  comparisonId: string;
  roast: Roast | null | undefined;
  loading: boolean;
  roasting: boolean;
  picker: Picker;
  /** Show another profile's feedback, e.g. a version just made. */
  onOpenProfile: (columnId: string) => void;
  onRoast: () => void;
  onView: (view: "edit" | "preview") => void;
}) {
  const name = nameOf(column);
  const { lens, tone } = picker;
  const chat = useAskSwipeStats();
  // Versions copied from this profile, named "Tinder v2", "Tinder v3"...
  const versions = columns
    .filter((c) => c.sourceColumnId === column.id)
    .map((c, i) => ({ c, n: versionNumber(nameOf(c), name) ?? i + 2 }))
    .sort((a, b) => b.n - a.n);
  const latest = versions[0];
  const nextName = `${name} v${(latest?.n ?? 1) + 1}`;
  const makeVersion = useMakeVersion(
    column,
    comparisonId,
    nextName,
    onOpenProfile,
  );

  if (roasting) {
    return (
      <RoastLoadingState
        tone={lens === DEFAULT_PROFILE_ROAST_LENS ? tone : CREATOR_TONE}
        mode="roasting"
      />
    );
  }

  if (!roast) {
    const photos = photosOf(column).slice(0, 6);
    if (!canRoast(column)) {
      return (
        <section className="bg-card flex flex-col items-start gap-3 rounded-2xl border p-6 lg:p-8">
          <h2 className="text-2xl font-bold tracking-[-0.02em]">
            Roast {name}
          </h2>
          <p className="text-muted-foreground text-sm">
            Add photos or prompts to {name} first.
          </p>
          <Button onClick={() => onView("edit")}>Go to Edit</Button>
        </section>
      );
    }
    return (
      <section className="bg-card grid items-center gap-x-10 gap-y-6 rounded-2xl border p-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:p-8">
        <div className="flex flex-col items-start gap-5">
          <h2 className="text-[28px] leading-[34px] font-bold tracking-[-0.02em]">
            Roast {name}
          </h2>
          <p className="text-muted-foreground text-[15px] leading-relaxed">
            What works, what to cut, and a better bio, for this profile. Then
            try the fixes on a copy.
          </p>
          <Button size="lg" disabled={loading} onClick={onRoast}>
            <Flame className="size-4" />
            Roast {name}
          </Button>
        </div>
        <div className="space-y-2">
          <div className="grid grid-cols-6 gap-1.5">
            {photos.map((p, i) => (
              <div
                key={p.id}
                className="relative aspect-[2/3] overflow-hidden rounded-md"
              >
                <Image
                  src={p.attachment.url}
                  alt={p.caption || `Photo ${i + 1}`}
                  fill
                  sizes="80px"
                  className="object-cover"
                  style={cropStyle(p.crop)}
                />
              </div>
            ))}
          </div>
          <p className="text-muted-foreground font-mono text-xs">
            {contentLine(column)}
          </p>
        </div>
      </section>
    );
  }

  // Roasters this profile has, with the one on screen first if it is new.
  const roasted = column.roastStatus.lenses.includes(lens)
    ? column.roastStatus.lenses
    : [lens, ...column.roastStatus.lenses];
  const ask = (text: string) => chat?.ask(text, { columnId: column.id });

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center gap-2">
        <RoasterChips keys={roasted} lens={lens} onLens={picker.onLens} />
        <Button variant="ghost" size="sm" onClick={onRoast}>
          <Plus className="size-4" />
          Another roaster
        </Button>
        {chat && (
          <div className="ml-auto flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                ask(
                  `Let's work on my ${name} prompts. Using this roast, give me two rewrites for each answer in my voice, then ask which to save.`,
                )
              }
            >
              <Sparkles className="text-primary size-4" />
              Rewrite prompts with me
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                ask(
                  `Let's plan ${nextName}. Using this roast, which photos should I keep, cut and lead with, and what should the bio say?`,
                )
              }
            >
              <Sparkles className="text-primary size-4" />
              Plan {nextName} with me
            </Button>
          </div>
        )}
      </div>

      <ProfileRoastResult
        key={`${column.id}-${lens}-${String(roast.updatedAt)}`}
        columnId={column.id}
        comparisonId={comparisonId}
        displayName={name}
        lens={lens}
        roast={roast}
        onReRoast={onRoast}
        versionDraft={{
          name,
          nextName,
          existing: latest && {
            name: nameOf(latest.c),
            onOpen: () => onOpenProfile(latest.c.id),
          },
          attachmentIdOf: (contentId) =>
            column.content.find((c) => c.id === contentId)?.attachmentId ??
            undefined,
          saving: makeVersion.isPending,
          onSave: (draft, rewriteIndex) =>
            makeVersion.mutate({
              columnId: column.id,
              mode: "newVersion",
              lens,
              photos: draft.photos,
              rewriteIndex: draft.includeBio ? rewriteIndex : undefined,
              includePrompts: draft.includePrompts,
            }),
        }}
      />
    </div>
  );
}

interface Picker {
  lens: ProfileRoastLensKey;
  onLens: (lens: ProfileRoastLensKey) => void;
  tone: Tone;
  onTone: (tone: Tone) => void;
}

function Eyebrow({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <p
      className={cn(
        "text-muted-foreground font-mono text-[11px] font-medium tracking-[0.08em] uppercase",
        className,
      )}
    >
      {children}
    </p>
  );
}

function RoasterGrid({
  lens,
  onLens,
}: {
  lens: ProfileRoastLensKey;
  onLens: (lens: ProfileRoastLensKey) => void;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {PROFILE_ROAST_LENS_KEYS.map((key) => {
        const l = PROFILE_ROAST_LENSES[key];
        const on = key === lens;
        return (
          <button
            key={key}
            type="button"
            aria-pressed={on}
            onClick={() => onLens(key)}
            className={cn(
              "flex flex-col gap-3 rounded-xl border p-4 text-left transition-colors",
              on
                ? "border-primary/40 bg-brand-50"
                : "bg-background hover:bg-muted/60",
            )}
          >
            <span className="flex items-center gap-3">
              <LensMark lensKey={key} size="lg" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">
                  {l.creatorName}
                </span>
                <span className="text-muted-foreground block truncate text-xs">
                  {l.handle ?? l.label}
                </span>
              </span>
              {on && <Check className="text-primary size-4 shrink-0" />}
            </span>
            <span className="text-sm leading-snug">{l.promise}</span>
            <span className="text-muted-foreground text-xs leading-snug">
              {l.bestFor}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function RoasterChips({
  keys = PROFILE_ROAST_LENS_KEYS,
  lens,
  onLens,
}: {
  keys?: readonly ProfileRoastLensKey[];
  lens: ProfileRoastLensKey;
  onLens: (lens: ProfileRoastLensKey) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {keys.map((key) => {
        const l = PROFILE_ROAST_LENSES[key];
        const on = key === lens;
        return (
          <button
            key={key}
            type="button"
            aria-pressed={on}
            onClick={() => onLens(key)}
            className={cn(
              "flex items-center gap-2 rounded-full border py-1 pr-3.5 pl-1 text-sm font-medium transition-colors",
              on
                ? "border-primary/40 bg-brand-50 text-brand-700"
                : "bg-background hover:bg-muted",
            )}
          >
            <LensMark lensKey={key} />
            {l.creatorName}
          </button>
        );
      })}
    </div>
  );
}

function LensMark({
  lensKey,
  size = "sm",
}: {
  lensKey: ProfileRoastLensKey;
  size?: "sm" | "lg";
}) {
  const lens = PROFILE_ROAST_LENSES[lensKey];
  const box = size === "lg" ? "size-11" : "size-6";
  if (lensKey === DEFAULT_PROFILE_ROAST_LENS) {
    return (
      <span
        className={cn(
          "bg-primary text-primary-foreground grid shrink-0 place-items-center rounded-full",
          box,
        )}
      >
        <SwipeStatsMark className={size === "lg" ? "size-7" : "size-4"} />
      </span>
    );
  }
  return (
    <span
      className={cn(
        "relative grid shrink-0 place-items-center overflow-hidden rounded-full bg-violet-500/15 text-[10px] font-bold text-violet-700 dark:text-violet-200",
        box,
      )}
    >
      {lens.imageSrc ? (
        <Image
          src={lens.imageSrc}
          alt=""
          fill
          sizes={size === "lg" ? "44px" : "24px"}
          className="object-cover"
        />
      ) : (
        lens.avatar
      )}
    </span>
  );
}

function ScopePill({
  on,
  onClick,
  children,
}: {
  on: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={cn(
        "flex h-8 items-center gap-2 rounded-full border px-3.5 text-sm font-medium transition-colors",
        on
          ? "border-foreground bg-foreground text-background"
          : "bg-background hover:bg-muted",
      )}
    >
      {children}
    </button>
  );
}

/** "Tinder v3" made from "Tinder" is version 3; anything else is null. */
function versionNumber(title: string, source: string): number | null {
  const prefix = `${source} v`;
  if (!title.startsWith(prefix)) return null;
  const n = Number(title.slice(prefix.length));
  return Number.isInteger(n) && n > 1 ? n : null;
}

/** Makes the next version from the roast and opens its feedback. */
function useMakeVersion(
  column: Column,
  comparisonId: string,
  nextName: string,
  onMade: (columnId: string) => void,
) {
  const domain = useDomain();
  const queryClient = useQueryClient();
  const updateColumn = useMutation(
    domain.profileCompare.updateColumn.mutationOptions(),
  );
  return useMutation(
    domain.roast.applyRoast.mutationOptions({
      onSuccess: async ({ columnId }) => {
        // The copy is otherwise just "Copy"; name it after its source.
        await updateColumn.mutateAsync({ columnId, title: nextName });
        await queryClient.invalidateQueries(
          domain.profileCompare.get.queryOptions({
            input: { id: comparisonId },
          }),
        );
        onMade(columnId);
        toast.success(`Made ${nextName}`);
      },
      onError: (error) =>
        toast.error(error.message || "Couldn't make the copy"),
    }),
  );
}
