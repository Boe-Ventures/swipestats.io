"use client";

import { useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { useMutation, useQuery } from "@tanstack/react-query";

import { ButtonLink } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { useDomain } from "@/domain/react";
import { authClient } from "@/server/better-auth/client";
import { ShareNotFound, ShareTopBar } from "@/components/share/share-shell";
import { FeedbackPanel } from "./feedback-panel";
import {
  Landing,
  Sent,
  VersionWrap,
  YourVersion,
  type BuildResult,
} from "./flow-screens";
import { RateStage } from "./rate-stage";
import {
  buildVersions,
  ensureGuest,
  useFriendFeedback,
  type SharePhoto,
  type ShareVersion,
} from "./use-friend-feedback";

type Screen =
  | { name: "land" }
  | { name: "rate"; v: number; p: number }
  | { name: "wrap"; v: number }
  | { name: "build" }
  | { name: "sent"; stack: SharePhoto[]; summary: string };

/**
 * The page a friend opens from a text: the versions side by side, then the
 * photos one by one on a three-step scale, then their own version.
 */
export default function SharedComparisonPage() {
  const { shareKey } = useParams<{ shareKey: string }>();
  const domain = useDomain();
  const { data: comparison, isLoading } = useQuery(
    domain.profileCompare.getPublic.queryOptions({ input: { shareKey } }),
  );

  if (isLoading) {
    return (
      <div className="bg-background min-h-screen">
        <ShareTopBar />
        <div className="px-[18px] pt-6 sm:px-6 lg:px-10">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="mt-3 h-16 w-96 max-w-full" />
          <div className="mt-6 flex gap-3 overflow-hidden">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton
                key={i}
                className="aspect-[2/3] w-[min(64vw,250px)] shrink-0 rounded-[20px] lg:w-[300px]"
              />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (!comparison) {
    return (
      <ShareNotFound
        title="Comparison not found"
        description="This comparison may have been deleted or is no longer public."
      />
    );
  }

  return (
    <FriendFlow
      shareKey={shareKey}
      comparisonId={comparison.id}
      who={comparison.profileName || "Your friend"}
      age={comparison.age}
      versions={buildVersions(comparison)}
      commentPanel={<FeedbackPanel comparison={comparison} />}
    />
  );
}

function FriendFlow({
  shareKey,
  comparisonId,
  who,
  age,
  versions,
  commentPanel,
}: {
  shareKey: string;
  comparisonId: string;
  who: string;
  age: number | null;
  versions: ShareVersion[];
  commentPanel: React.ReactNode;
}) {
  const domain = useDomain();
  const { data: session } = authClient.useSession();
  const feedback = useFriendFeedback(shareKey, comparisonId);
  const [screen, setScreen] = useState<Screen>({ name: "land" });
  const [commentAllOpen, setCommentAllOpen] = useState(false);

  const unique = useMemo(
    () => versions.flatMap((v) => v.photos.filter((p) => p.isNew)),
    [versions],
  );
  const ratedCount = unique.filter(
    (p) => feedback.byPhoto.get(p.attachmentId)?.rating,
  ).length;

  // ---- Navigation: new photos only, version by version ----
  const newIndexes = (v: number) =>
    versions[v]!.photos.flatMap((p, i) => (p.isNew ? [i] : []));
  const enterVersion = (v: number) => {
    if (v >= versions.length) return setScreen({ name: "build" });
    const first = newIndexes(v)[0];
    setScreen(
      first === undefined ? { name: "wrap", v } : { name: "rate", v, p: first },
    );
  };
  const next = () => {
    if (screen.name !== "rate") return;
    const after = newIndexes(screen.v).find((i) => i > screen.p);
    setScreen(
      after === undefined
        ? { name: "wrap", v: screen.v }
        : { name: "rate", v: screen.v, p: after },
    );
  };
  const prev = () => {
    if (screen.name !== "rate") return;
    const before = newIndexes(screen.v)
      .filter((i) => i < screen.p)
      .at(-1);
    if (before !== undefined)
      return setScreen({ name: "rate", v: screen.v, p: before });
    setScreen(
      screen.v > 0 ? { name: "wrap", v: screen.v - 1 } : { name: "land" },
    );
  };
  const start = () => {
    for (const [v, version] of versions.entries()) {
      const p = version.photos.findIndex(
        (photo) =>
          photo.isNew && !feedback.byPhoto.get(photo.attachmentId)?.rating,
      );
      if (p >= 0) return setScreen({ name: "rate", v, p });
    }
    setScreen({ name: "build" });
  };

  // ---- Sending ----
  const rename = useMutation(
    domain.profileCompare.updateAnonymousUserName.mutationOptions(),
  );
  const createVersion = useMutation(
    domain.profileCompare.createFriendColumn.mutationOptions(),
  );
  const [sending, setSending] = useState(false);
  const send = async (result: BuildResult) => {
    setSending(true);
    try {
      await ensureGuest();
      const name = result.name.trim();
      if (name && name !== guestName) {
        await rename.mutateAsync({ name }).catch(() => undefined);
      }
      const note = result.note.trim();
      if (note) {
        await feedback.comment.mutateAsync({ comparisonId, body: note });
      }
      const withVersion = result.includeVersion && result.stack.length > 0;
      if (withVersion) {
        await createVersion.mutateAsync({
          shareKey,
          columnLabel: `${name || "A friend"}'s version`,
          photoAttachmentIds: result.stack.map((p) => p.attachmentId),
        });
      }
      const changes = feedback.verdicts.filter((v) => v.suggestion).length;
      const parts = [
        `${ratedCount} ${ratedCount === 1 ? "rating" : "ratings"}`,
        changes > 0 &&
          `${changes} suggested ${changes === 1 ? "change" : "changes"}`,
        note && "your note",
        withVersion && "your version of the profile",
      ].filter(
        (part): part is string => typeof part === "string" && part.length > 0,
      );
      setScreen({
        name: "sent",
        stack: withVersion ? result.stack : [],
        summary: `${listJoin(parts)}.`,
      });
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Couldn't send that.",
      );
    } finally {
      setSending(false);
    }
  };

  if (screen.name === "rate") {
    return (
      <RateStage
        versions={versions}
        versionIndex={screen.v}
        photoIndex={screen.p}
        who={who}
        feedback={feedback}
        ratedCount={ratedCount}
        totalPhotos={unique.length}
        onGo={(v, p) => setScreen({ name: "rate", v, p })}
        onNext={next}
        onPrev={prev}
        onWrap={() => setScreen({ name: "wrap", v: screen.v })}
        onExit={() => setScreen({ name: "land" })}
      />
    );
  }

  // Guests start with a generated "Guest-1a2b3c4d" name; only a typed one counts.
  const guestName =
    session?.user.name && !/^(Guest-|Anonymous$)/.test(session.user.name)
      ? session.user.name
      : null;

  return (
    <div className="bg-background flex min-h-dvh flex-col">
      <ShareTopBar
        right={
          <div className="flex items-center gap-3">
            <span className="text-muted-foreground font-mono text-xs">
              {ratedCount} of {unique.length} rated
            </span>
            <ButtonLink
              href="/profile-compare"
              variant="outline"
              size="sm"
              className="hidden sm:inline-flex"
            >
              Make your own
            </ButtonLink>
          </div>
        }
      />
      {screen.name === "land" ? (
        <Landing
          versions={versions}
          shareKey={shareKey}
          who={who}
          age={age}
          ratedCount={ratedCount}
          totalPhotos={unique.length}
          onStart={start}
          onOpenVersion={(v, p) =>
            p === undefined
              ? enterVersion(v)
              : setScreen({ name: "rate", v, p })
          }
          onCommentAll={() => setCommentAllOpen(true)}
          onBuild={() => setScreen({ name: "build" })}
        />
      ) : screen.name === "wrap" ? (
        <VersionWrap
          versions={versions}
          versionIndex={screen.v}
          byPhoto={feedback.byPhoto}
          onBack={() => {
            const last = newIndexes(screen.v).at(-1);
            setScreen(
              last === undefined
                ? { name: "land" }
                : { name: "rate", v: screen.v, p: last },
            );
          }}
          onNext={() => enterVersion(screen.v + 1)}
          onOpenPhoto={(p) => setScreen({ name: "rate", v: screen.v, p })}
          onNote={(body) =>
            feedback.comment.mutateAsync({
              columnId: versions[screen.v]!.id,
              body,
            })
          }
        />
      ) : screen.name === "build" ? (
        <YourVersion
          versions={versions}
          byPhoto={feedback.byPhoto}
          who={who}
          guestName={guestName}
          sending={sending}
          onBack={() => setScreen({ name: "wrap", v: versions.length - 1 })}
          onSend={(result) => void send(result)}
        />
      ) : (
        <Sent
          who={who}
          stack={screen.stack}
          summary={screen.summary}
          onChange={() => setScreen({ name: "land" })}
        />
      )}

      <Dialog
        open={commentAllOpen}
        onOpenChange={setCommentAllOpen}
        size="sheet"
        title="Comment on everything"
      >
        <div className="-mx-5 flex h-[60vh] flex-col">{commentPanel}</div>
      </Dialog>
    </div>
  );
}

function listJoin(parts: string[]) {
  if (parts.length <= 1) return parts.join("");
  return `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;
}
