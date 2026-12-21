"use client";

import { useMemo, useState } from "react";
import { useParams } from "next/navigation";
import Image from "next/image";
import { ImageOff, Layers, List, Send } from "lucide-react";

import { Button, ButtonLink } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/components/ui/lib/utils";
import { ShareNotFound, ShareTopBar } from "@/components/share/share-shell";

import { useDomain } from "@/domain/react";
import { useQuery } from "@tanstack/react-query";
import type { DataProvider } from "@/server/db/schema";
import {
  getProviderConfig,
  type DisplayMode,
  type ProviderConfig,
} from "@/app/app/profile-compare/[id]/provider-config";
import { StackView } from "@/app/app/profile-compare/[id]/stack-view";
import { FlowView } from "@/app/app/profile-compare/[id]/flow-view";
import type { ViewColumn } from "@/app/app/profile-compare/[id]/view-column";
import { SelectedPhotosGrid } from "./selected-photos-grid";
import { PublishDialog } from "./publish-dialog";

const MAX_PHOTOS = 6;

/** The apps offered in the segmented control, plus the comparison's own. */
const STYLE_PROVIDERS: DataProvider[] = ["TINDER", "HINGE", "RAYA"];

const kicker =
  "text-muted-foreground font-mono text-[10.5px] font-medium tracking-[0.07em] uppercase";
const headline =
  "text-foreground text-[clamp(30px,4vw,40px)] leading-[1.03] font-bold tracking-[-0.035em]";
const container = "mx-auto max-w-[1600px] px-4 sm:px-6 lg:px-10";

export default function FriendCreationPage() {
  const params = useParams<{ shareKey: string }>();
  const shareKey = params.shareKey;
  const domain = useDomain();

  const [selectedPhotos, setSelectedPhotos] = useState<string[]>([]);
  const [showPublishDialog, setShowPublishDialog] = useState(false);
  const [sent, setSent] = useState(false);
  // null = follow the comparison's own app; set = friend picked a different one
  const [providerOverride, setProviderOverride] = useState<DataProvider | null>(
    null,
  );
  // null = follow the provider's default view; set = user toggled Stack/Flow
  const [displayMode, setDisplayMode] = useState<DisplayMode | null>(null);

  const { data, isLoading } = useQuery(
    domain.profileCompare.getForFriendCreation.queryOptions({
      input: { shareKey },
    }),
  );

  const photos = useMemo(() => data?.photos ?? [], [data]);

  const togglePhoto = (photoId: string) => {
    setSelectedPhotos((prev) => {
      if (prev.includes(photoId)) return prev.filter((id) => id !== photoId);
      if (prev.length >= MAX_PHOTOS) return prev;
      return [...prev, photoId];
    });
  };

  // A StackView/FlowView column built from the selection, so the preview
  // matches the share page. Library photos carry no crop of their own.
  const previewColumn = useMemo(
    (): ViewColumn => ({
      bio: null,
      content: selectedPhotos.map((id) => {
        const photo = photos.find((p) => p.id === id);
        return {
          id,
          type: "photo",
          caption: null,
          crop: null,
          prompt: null,
          answer: null,
          attachment: photo ? { url: photo.url } : null,
        };
      }),
    }),
    [selectedPhotos, photos],
  );

  if (isLoading) return <LoadingState />;

  if (!data) {
    return (
      <ShareNotFound
        title="Comparison not found"
        description="This comparison may have been deleted or is no longer available."
      />
    );
  }

  const { comparison, owner } = data;
  const activeProvider = providerOverride ?? comparison.dataProvider;
  const providerConfig = getProviderConfig(activeProvider);
  const activeDisplayMode = displayMode ?? providerConfig.defaultDisplayMode;
  const ownerName = comparison.profileName || owner.name?.split(" ")[0] || null;
  const ownerPossessive = ownerName ? `${ownerName}'s` : "their";
  const pickedCount = selectedPhotos.length;
  const styleProviders = STYLE_PROVIDERS.includes(comparison.dataProvider)
    ? STYLE_PROVIDERS
    : [comparison.dataProvider, ...STYLE_PROVIDERS];

  const preview = (
    <ProfilePreview
      column={previewColumn}
      providerConfig={providerConfig}
      displayMode={activeDisplayMode}
      profileName={comparison.profileName ?? undefined}
      age={comparison.age ?? undefined}
    />
  );

  if (sent) {
    return (
      <div className="bg-background min-h-screen">
        <ShareTopBar />
        <main className="mx-auto flex max-w-[600px] flex-col items-center px-4 py-10 text-center sm:py-14">
          <div className="w-[260px]">{preview}</div>
          <h1 className={cn(headline, "mt-8")}>
            {ownerName ? `Sent to ${ownerName}` : "Sent"}
          </h1>
          <p className="text-muted-foreground mt-3 text-[15px]">
            Your version shows up in their comparison, next to the profiles they
            made.
          </p>
          <ButtonLink
            href={`/share/profile-compare/${shareKey}`}
            variant="outline"
            className="mt-6"
          >
            Back to the profiles
          </ButtonLink>

          <div className="bg-card mt-10 flex w-full flex-col items-center gap-4 rounded-[18px] border p-5 text-center sm:flex-row sm:text-left">
            <div className="flex shrink-0 gap-1.5" aria-hidden>
              {previewColumn.content.slice(0, 3).map((item) => (
                <div
                  key={item.id}
                  className="bg-muted relative h-11 w-9 overflow-hidden rounded-[8px]"
                >
                  {item.attachment && (
                    <Image
                      src={item.attachment.url}
                      alt=""
                      fill
                      sizes="36px"
                      className="object-cover"
                    />
                  )}
                </div>
              ))}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-foreground font-semibold">
                Want friends to judge yours?
              </p>
              <p className="text-muted-foreground text-sm">
                Put your own profiles side by side and send friends the link.
              </p>
            </div>
            <ButtonLink href="/profile-compare" className="shrink-0">
              Start yours
            </ButtonLink>
          </div>
        </main>
      </div>
    );
  }

  return (
    <>
      <PublishDialog
        open={showPublishDialog}
        onOpenChange={setShowPublishDialog}
        shareKey={shareKey}
        selectedPhotos={selectedPhotos}
        dataProvider={activeProvider}
        ownerName={ownerName}
        onSuccess={() => {
          setSent(true);
          window.scrollTo({ top: 0 });
        }}
      />

      <div className="bg-background min-h-screen pb-24">
        <ShareTopBar
          right={
            ownerName ? (
              <span className="text-muted-foreground truncate text-sm">
                Building a version for {ownerName}
              </span>
            ) : undefined
          }
        />

        {photos.length === 0 ? (
          <main className={cn(container, "py-16")}>
            <Empty className="mx-auto max-w-md border">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <ImageOff />
                </EmptyMedia>
                <EmptyTitle>No photos available</EmptyTitle>
                <EmptyDescription>
                  {ownerName ?? "The owner"} hasn&apos;t uploaded any photos
                  yet, so there&apos;s nothing to build with.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          </main>
        ) : (
          <main
            className={cn(
              container,
              "flex flex-col gap-7 py-6 lg:grid lg:grid-cols-[340px_minmax(0,1fr)] lg:gap-10 lg:py-9",
            )}
          >
            {/* Live preview, the same views the share page renders */}
            <aside className="lg:sticky lg:top-6 lg:self-start">
              <p className={cn(kicker, "mb-3 text-center lg:text-left")}>
                Their profile, your way
              </p>
              <div className="mx-auto w-[250px] lg:w-full">{preview}</div>
              <div className="mt-4 flex items-center justify-center gap-2">
                <Tabs
                  value={activeProvider}
                  onValueChange={setProviderOverride}
                >
                  <TabsList>
                    {styleProviders.map((provider) => (
                      <TabsTrigger key={provider} value={provider}>
                        {getProviderConfig(provider).name}
                      </TabsTrigger>
                    ))}
                  </TabsList>
                </Tabs>
                <Tabs value={activeDisplayMode} onValueChange={setDisplayMode}>
                  <TabsList>
                    <TabsTrigger value="stack" aria-label="Stack view">
                      <Layers />
                    </TabsTrigger>
                    <TabsTrigger value="flow" aria-label="Flow view">
                      <List />
                    </TabsTrigger>
                  </TabsList>
                </Tabs>
              </div>
            </aside>

            <section className="min-w-0">
              <h1 className={headline}>Pick {ownerPossessive} best photos</h1>
              <p className="text-muted-foreground mt-2 text-[15px]">
                Tap up to {MAX_PHOTOS}, in the order they should show.{" "}
                {photos.length} {photos.length === 1 ? "photo" : "photos"} in
                the library.
              </p>

              <div className="mt-5">
                <SelectedPhotosGrid
                  selectedPhotos={selectedPhotos}
                  photos={photos}
                  onReorder={setSelectedPhotos}
                  onRemove={togglePhoto}
                  maxSlots={MAX_PHOTOS}
                />
              </div>

              <div className="mt-5 grid grid-cols-3 gap-2 sm:grid-cols-4 sm:gap-2.5 lg:grid-cols-5 xl:grid-cols-7">
                {photos.map((photo) => {
                  const order = selectedPhotos.indexOf(photo.id) + 1;
                  const isPicked = order > 0;
                  const isFull = pickedCount >= MAX_PHOTOS;
                  return (
                    <button
                      key={photo.id}
                      type="button"
                      onClick={() => togglePhoto(photo.id)}
                      disabled={!isPicked && isFull}
                      aria-pressed={isPicked}
                      aria-label={
                        isPicked ? `Photo ${order}, tap to remove` : "Add photo"
                      }
                      className={cn(
                        "bg-muted relative aspect-[4/5] overflow-hidden rounded-[12px] transition",
                        "focus-visible:ring-ring/50 outline-none focus-visible:ring-[3px]",
                        isPicked
                          ? "ring-primary ring-offset-background ring-[2.5px] ring-offset-2"
                          : "hover:opacity-90",
                        !isPicked && isFull && "cursor-not-allowed opacity-40",
                      )}
                    >
                      <Image
                        src={photo.url}
                        alt={photo.originalFilename}
                        fill
                        sizes="(max-width: 640px) 33vw, (max-width: 1280px) 20vw, 160px"
                        className="object-cover"
                      />
                      {isPicked ? (
                        <span className="bg-primary text-primary-foreground ring-background absolute top-2 right-2 flex size-6 items-center justify-center rounded-full text-xs font-bold ring-2">
                          {order}
                        </span>
                      ) : (
                        <span className="absolute top-2 right-2 size-6 rounded-full border-2 border-white/90 bg-black/15 shadow-sm" />
                      )}
                    </button>
                  );
                })}
              </div>
            </section>
          </main>
        )}

        {/* Sticky action bar */}
        <div className="bg-background/95 fixed inset-x-0 bottom-0 z-30 border-t backdrop-blur">
          <div
            className={cn(
              container,
              "flex h-16 items-center justify-between gap-3",
            )}
          >
            <p className="text-muted-foreground min-w-0 truncate text-sm">
              <span className="text-foreground font-semibold">
                {pickedCount} of {MAX_PHOTOS}
              </span>{" "}
              picked
              <span className="hidden sm:inline">
                {" "}
                · drag the row above to reorder
              </span>
            </p>
            <div className="flex shrink-0 items-center gap-1.5">
              {pickedCount > 0 && (
                <Button variant="ghost" onClick={() => setSelectedPhotos([])}>
                  Clear
                </Button>
              )}
              <Button
                onClick={() => setShowPublishDialog(true)}
                disabled={pickedCount === 0}
              >
                {ownerName ? `Send to ${ownerName}` : "Send"}
                <Send />
              </Button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

function ProfilePreview({
  column,
  providerConfig,
  displayMode,
  profileName,
  age,
}: {
  column: ViewColumn;
  providerConfig: ProviderConfig;
  displayMode: DisplayMode;
  profileName?: string;
  age?: number;
}) {
  if (column.content.length === 0) {
    return (
      <div className="bg-muted/50 border-border flex aspect-[2/3] flex-col items-center justify-center rounded-[18px] border border-dashed p-6 text-center">
        <p className="text-foreground font-semibold">Nothing picked yet</p>
        <p className="text-muted-foreground mt-1 text-sm">
          Picked photos show up here as a {providerConfig.name} profile.
        </p>
      </div>
    );
  }

  const View = displayMode === "stack" ? StackView : FlowView;
  return (
    <View
      column={column}
      providerConfig={providerConfig}
      profileName={profileName}
      age={age}
    />
  );
}

function LoadingState() {
  return (
    <div className="bg-background min-h-screen">
      <ShareTopBar />
      <div
        className={cn(
          container,
          "flex flex-col gap-7 py-6 lg:grid lg:grid-cols-[340px_minmax(0,1fr)] lg:gap-10 lg:py-9",
        )}
      >
        <Skeleton className="mx-auto aspect-[2/3] w-[220px] rounded-[18px] lg:w-full" />
        <div className="space-y-5">
          <Skeleton className="h-10 w-72" />
          <Skeleton className="h-4 w-96 max-w-full" />
          <div className="grid grid-cols-6 gap-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton
                key={i}
                className="aspect-square rounded-[12px] sm:aspect-[7/5]"
              />
            ))}
          </div>
          <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 lg:grid-cols-5 xl:grid-cols-7">
            {Array.from({ length: 14 }).map((_, i) => (
              <Skeleton key={i} className="aspect-[4/5] rounded-[12px]" />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
