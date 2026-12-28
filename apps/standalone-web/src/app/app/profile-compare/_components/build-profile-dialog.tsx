"use client";

import { useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { ListOrdered, Sparkles } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { cn } from "@/components/ui/lib/utils";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toast";
import { useUpgrade } from "@/contexts/UpgradeContext";
import { useDomain } from "@/domain/react";
import { useSubscription } from "@/hooks/useSubscription";
import { readPhotoAnalysis } from "@/lib/photo-analysis";
import { MAX_PROFILE_PHOTOS } from "@/lib/profile-compare/profile-fields";
import { getDefaultComparisonName } from "../_lib/default-name";
import type { GalleryPhoto } from "../_hooks/usePhotoActions";
import {
  COMPOSE_PROVIDERS,
  composeProviderLabel,
  type ComposeProvider,
} from "../compose-providers";
import { getProviderConfig } from "../[id]/provider-config";
import { ProviderIconChip } from "../[id]/provider-icon-chip";

const NEW = "new";

interface BuildProfileDialogProps {
  onClose: () => void;
  /** The photos to build from, in the order they were picked. */
  photos: readonly GalleryPhoto[];
  /** False when nothing was picked and `photos` is the whole library. */
  picked: boolean;
  /** Add to this comparison instead of asking which one. */
  comparisonId?: string;
  onAnalyze: (photos: readonly GalleryPhoto[]) => Promise<void>;
  onBuilt: () => void;
}

/** Turns gallery photos into a profile, in your order or in AI's. */
export function BuildProfileDialog({
  onClose,
  photos,
  picked,
  comparisonId,
  onAnalyze,
  onBuilt,
}: BuildProfileDialogProps) {
  const domain = useDomain();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { effectiveTier } = useSubscription();
  const { openUpgradeModal } = useUpgrade();
  const isPaid = effectiveTier === "PLUS" || effectiveTier === "ELITE";

  const [provider, setProvider] = useState<ComposeProvider>("TINDER");
  const [target, setTarget] = useState(comparisonId ?? NEW);
  const [withAi, setWithAi] = useState(!picked);
  const [step, setStep] = useState<string | null>(null);

  const comparisons = useQuery(domain.profileCompare.list.queryOptions());
  const create = useMutation(domain.profileCompare.create.mutationOptions());
  const addColumn = useMutation(
    domain.profileCompare.addColumn.mutationOptions(),
  );
  const compose = useMutation(domain.profileCompose.compose.mutationOptions());

  const unanalyzed = photos.filter((p) => !readPhotoAnalysis(p.metadata));
  const tooMany = !withAi && photos.length > MAX_PROFILE_PHOTOS;
  const isShared = comparisons.data?.some((c) => c.id === target && c.isPublic);

  const build = async () => {
    if (withAi && !isPaid) {
      openUpgradeModal({ feature: "aiRoast" });
      return;
    }
    const photoAttachmentIds = photos.map((p) => p.id);
    try {
      let id = target;
      if (withAi) {
        if (unanalyzed.length) {
          setStep("Analyzing…");
          await onAnalyze(unanalyzed);
        }
        setStep("Building…");
        const result = await compose.mutateAsync({
          provider,
          photoAttachmentIds,
          comparisonId: target === NEW ? null : target,
        });
        id = result.comparisonId;
      } else {
        setStep("Building…");
        if (target === NEW) {
          const created = await create.mutateAsync({
            name: getDefaultComparisonName(),
            columns: [],
          });
          id = created.id;
          // A retry after a failed second step reuses it.
          setTarget(id);
        }
        await addColumn.mutateAsync({
          comparisonId: id,
          dataProvider: provider,
          photoAttachmentIds,
        });
      }
      await queryClient.invalidateQueries({
        queryKey: domain.profileCompare.key(),
      });
      toast.success(`${composeProviderLabel(provider)} profile added`);
      onBuilt();
      if (!comparisonId) router.push(`/app/profile-compare/${id}`);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Couldn't build the profile",
      );
      setStep(null);
    }
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && !step && onClose()}
      title="Build a profile"
      description={
        picked
          ? `From the ${photos.length === 1 ? "photo" : `${photos.length} photos`} you picked.`
          : `From all ${photos.length} photos in your library.`
      }
      footer={
        <Button
          onClick={() => void build()}
          loading={!!step}
          disabled={tooMany || comparisons.isPending}
        >
          {step ?? "Build profile"}
        </Button>
      }
    >
      <div className="space-y-5">
        {picked && (
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {photos.map((photo, index) => (
              <span
                key={photo.id}
                className="bg-muted relative aspect-[4/5] w-14 flex-none overflow-hidden rounded-lg"
              >
                <Image
                  src={photo.url}
                  alt=""
                  fill
                  sizes="56px"
                  className="object-cover"
                />
                <span className="absolute bottom-1 left-1 rounded bg-black/60 px-1 text-[10px] font-semibold text-white">
                  {index + 1}
                </span>
              </span>
            ))}
          </div>
        )}

        <fieldset disabled={!!step}>
          <legend className="mb-2 text-sm font-medium">App</legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {COMPOSE_PROVIDERS.map(({ key, label }) => (
              <Button
                key={key}
                variant="soft"
                aria-pressed={provider === key}
                onClick={() => setProvider(key)}
                className="h-11 justify-start"
              >
                <ProviderIconChip
                  config={getProviderConfig(key)}
                  decorative
                  className="size-5 rounded-md"
                />
                {label}
              </Button>
            ))}
          </div>
        </fieldset>

        {picked && (
          <fieldset disabled={!!step}>
            <legend className="mb-2 text-sm font-medium">Photos</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              <Choice
                icon={<ListOrdered />}
                title="Keep my order"
                text="The order you picked them in."
                on={!withAi}
                onClick={() => setWithAi(false)}
              />
              <Choice
                icon={<Sparkles />}
                title="Let AI choose"
                text="Picks up to 6, orders them and writes a bio."
                plus={!isPaid}
                on={withAi}
                onClick={() => setWithAi(true)}
              />
            </div>
          </fieldset>
        )}
        {!picked && (
          <p className="text-sm">
            AI picks up to 6 photos, puts them in order and writes a bio.
          </p>
        )}

        {!comparisonId && !!comparisons.data?.length && (
          <div className="space-y-2">
            <p className="text-sm font-medium" id="build-target">
              Add it to
            </p>
            <Select
              aria-labelledby="build-target"
              value={target}
              onValueChange={(value) => value && setTarget(value)}
              disabled={!!step}
              options={[
                { value: NEW, label: "A new comparison" },
                ...comparisons.data.map((c) => ({
                  value: c.id,
                  label: c.name ?? "Untitled comparison",
                })),
              ]}
            />
          </div>
        )}

        {isShared && (
          <p className="text-sm text-amber-700 dark:text-amber-400">
            This comparison is shared by link, so these photos will show there.
          </p>
        )}
        {tooMany && (
          <p className="text-destructive text-sm" role="alert">
            A profile holds up to {MAX_PROFILE_PHOTOS} photos. You picked{" "}
            {photos.length}.
          </p>
        )}
        {withAi && isPaid && unanalyzed.length > 0 && (
          <p className="text-muted-foreground text-sm">
            {unanalyzed.length === 1
              ? "1 photo gets"
              : `${unanalyzed.length} photos get`}{" "}
            analyzed first.
          </p>
        )}
      </div>
    </Dialog>
  );
}

function Choice({
  icon,
  title,
  text,
  plus,
  on,
  onClick,
}: {
  icon: React.ReactNode;
  title: string;
  text: string;
  plus?: boolean;
  on: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        "focus-visible:ring-ring/50 cursor-pointer rounded-xl border p-4 text-left transition outline-none focus-visible:ring-[3px] [&_svg]:size-4",
        on ? "border-primary ring-primary ring-1" : "hover:bg-muted/50",
      )}
    >
      <span className="flex items-center gap-2 text-sm font-semibold">
        <span className={on ? "text-primary" : "text-muted-foreground"}>
          {icon}
        </span>
        {title}
        {plus && (
          <Badge variant="secondary" className="ml-auto">
            Plus
          </Badge>
        )}
      </span>
      <span className="text-muted-foreground mt-1 block text-[13px] leading-5">
        {text}
      </span>
    </button>
  );
}
