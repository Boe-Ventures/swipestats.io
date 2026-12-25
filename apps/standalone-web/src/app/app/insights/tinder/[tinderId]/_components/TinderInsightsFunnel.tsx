"use client";

import { useState, useEffect } from "react";
import { Edit2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/components/ui/toast";
import { useTheme } from "@/components/ui/theme";
import { useTinderProfile } from "../TinderProfileProvider";
import { FunnelAiStrip } from "@/app/app/insights/_shared/FunnelAiStrip";
import { FunnelDatesLink } from "@/app/app/insights/_shared/FunnelDatesLink";
import { useRealConversationsEstimate } from "@/app/app/insights/_shared/useRealConversationsEstimate";
import { useDomain } from "@/domain/react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { type FunnelVariant } from "./funnel-colors";
import { TinderInsightsFunnelSVG } from "./TinderInsightsFunnelSVG";
import { readyRealConversationsCount } from "@/lib/real-conversations/contract";

export function TinderInsightsFunnel({
  variant = "neutral",
  children,
}: {
  variant?: FunnelVariant;
  /** Continues the chart below its last stage, for the homepage demo. */
  children?: React.ReactNode;
} = {}) {
  const { profile, meta, tinderId, readonly, isOwner } = useTinderProfile();
  const domain = useDomain();
  const { resolvedTheme } = useTheme();
  const estimate = useRealConversationsEstimate({
    provider: "TINDER",
    profileId: tinderId,
    initialStatus: isOwner ? (meta?.realConversationsStatus ?? null) : null,
  });

  const [dialogOpen, setDialogOpen] = useState(false);
  const [formData, setFormData] = useState({
    dateAttended: 0,
    sleptWithEventually: 0,
    relationshipsStarted: 0,
  });

  const customDataQuery = useQuery(
    domain.customData.get.queryOptions({
      input: { tinderProfileId: tinderId },
      ...{ refetchOnWindowFocus: false, enabled: !readonly },
    }),
  );

  const upsertMutation = useMutation(
    domain.customData.upsert.mutationOptions({
      onSuccess: () => {
        toast.success("Outcomes saved successfully");
        setDialogOpen(false);
        void customDataQuery.refetch();
      },
      onError: () => {
        toast.error("Failed to save outcomes");
      },
    }),
  );

  // Pre-fill form when data loads
  useEffect(() => {
    if (customDataQuery.data) {
      setFormData({
        dateAttended: customDataQuery.data.dateAttended ?? 0,
        sleptWithEventually: customDataQuery.data.sleptWithEventually ?? 0,
        relationshipsStarted: customDataQuery.data.relationshipsStarted ?? 0,
      });
    }
  }, [customDataQuery.data]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    upsertMutation.mutate({
      tinderProfileId: tinderId,
      ...formData,
    });
  };

  const handleNumberChange = (field: keyof typeof formData, value: string) => {
    const numValue = value === "" ? 0 : parseInt(value, 10);
    if (!isNaN(numValue) && numValue >= 0) {
      setFormData((prev) => ({ ...prev, [field]: numValue }));
    }
  };

  const _handleShare = () => {
    toast.info("Share functionality coming soon!");
  };

  if (!profile || !meta) return null;

  // Compute derived values for the funnel SVG
  const combinedSwipesTotal =
    (meta.swipeLikesTotal ?? 0) + (meta.swipePassesTotal ?? 0);

  // A saved total still counts, for people who don't mark every chat.
  const customData = customDataQuery.data;
  const datesMarked = customData?.datesMarked ?? 0;
  const dates = Math.max(customData?.dateAttended ?? 0, datesMarked);
  const real = readyRealConversationsCount(meta);

  const madePlans = customData?.madePlans ?? null;

  const globalMeta = {
    ...meta,
    combinedSwipesTotal,
    // Someone they met did chat with them, whatever the AI made of it.
    realConversations: real === null ? null : Math.max(real, datesMarked),
    madePlans:
      real === null || madePlans === null
        ? null
        : Math.max(madePlans, datesMarked),
  };

  const offersAi =
    isOwner &&
    globalMeta.realConversations === null &&
    meta.conversationsWithMessages > 0;
  const showsAiStrip =
    offersAi ||
    (isOwner &&
      globalMeta.realConversations !== null &&
      (estimate.running || estimate.canRunAgain));

  return (
    <>
      <Card className="overflow-hidden pb-0">
        <CardHeader>
          <div className="flex items-start justify-between gap-4">
            <CardTitle>Swipe funnel</CardTitle>
            {!readonly && (
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setDialogOpen(true)}
                  className="shrink-0"
                >
                  <Edit2 className="mr-2 h-4 w-4" />
                  {dates > 0 ? "Edit" : "Add"} outcomes
                </Button>
                {/* <Button
                  variant="outline"
                  size="sm"
                  onClick={handleShare}
                  className="shrink-0"
                >
                  <Share2 className="mr-2 h-4 w-4" />
                  Share
                </Button> */}
              </div>
            )}
          </div>
        </CardHeader>
        <CardContent className="flex flex-1 flex-col p-0">
          <TinderInsightsFunnelSVG
            globalMeta={globalMeta}
            outcomes={{
              dates,
              relationships: customData?.relationshipsStarted ?? 0,
              sexualEncounters: customData?.sleptWithEventually ?? 0,
            }}
            variant={variant}
            theme={resolvedTheme}
            headline={readonly ? "Swiped" : undefined}
            fillHeight
            pendingRealChats={
              offersAi ? (estimate.running ? "running" : "idle") : undefined
            }
          />

          {showsAiStrip && (
            <FunnelAiStrip
              estimate={estimate}
              done={!offersAi}
              count={`${meta.conversationsWithMessages.toLocaleString("en-US")} messaged ${meta.conversationsWithMessages === 1 ? "match" : "matches"}`}
            />
          )}
          {isOwner &&
            customData &&
            dates === 0 &&
            meta.conversationsWithMessages > 0 && (
              <FunnelDatesLink
                href={`/app/insights/tinder/${tinderId}/messages`}
              />
            )}
          {children}
        </CardContent>
      </Card>

      {/* Outcomes Dialog */}
      <Dialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        title="Real-World Outcomes"
        description="Track what happened beyond the app with your Tinder matches"
      >
        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="dateAttended">Dates Attended</Label>
              <Input
                id="dateAttended"
                type="number"
                min="0"
                step="1"
                inputMode="numeric"
                value={formData.dateAttended}
                onChange={(e) =>
                  handleNumberChange("dateAttended", e.target.value)
                }
              />
              <p className="text-muted-foreground text-xs">
                {datesMarked > 0
                  ? `You marked ${datesMarked.toLocaleString("en-US")} in Messages. The funnel shows the higher number.`
                  : "How many dates from Tinder did you go on?"}
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="sleptWithEventually">Sexual Encounters</Label>
              <Input
                id="sleptWithEventually"
                type="number"
                min="0"
                step="1"
                inputMode="numeric"
                value={formData.sleptWithEventually}
                onChange={(e) =>
                  handleNumberChange("sleptWithEventually", e.target.value)
                }
              />
              <p className="text-muted-foreground text-xs">
                How many matches did you become intimate with?
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="relationshipsStarted">
                Relationships Started
              </Label>
              <Input
                id="relationshipsStarted"
                type="number"
                min="0"
                step="1"
                inputMode="numeric"
                value={formData.relationshipsStarted}
                onChange={(e) =>
                  handleNumberChange("relationshipsStarted", e.target.value)
                }
              />
              <p className="text-muted-foreground text-xs">
                How many became official relationships?
              </p>
            </div>
          </div>

          {/* Actions */}
          <div className="flex justify-end gap-2 pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => setDialogOpen(false)}
              disabled={upsertMutation.isPending}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={upsertMutation.isPending}>
              {upsertMutation.isPending
                ? "Saving..."
                : dates > 0
                  ? "Update"
                  : "Save"}
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
