"use client";

import { useState, useEffect } from "react";
import { Edit2 } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { SimpleDialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/components/ui/toast";
import { useTheme } from "@/components/ui/theme";
import { useTinderProfile } from "../TinderProfileProvider";
import { FunnelAiFlow } from "@/app/app/insights/_shared/FunnelAiFlow";
import { useRealConversationsEstimate } from "@/app/app/insights/_shared/useRealConversationsEstimate";
import { useDomain } from "@/domain/react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { type FunnelVariant } from "./funnel-colors";
import { TinderInsightsFunnelSVG } from "./TinderInsightsFunnelSVG";
import { readyRealConversationsCount } from "@/lib/real-conversations/contract";

export function TinderInsightsFunnel({
  variant = "neutral",
}: {
  variant?: FunnelVariant;
} = {}) {
  const { profile, meta, tinderId, readonly, isOwner } = useTinderProfile();
  const domain = useDomain();
  const { resolvedTheme } = useTheme();
  const estimate = useRealConversationsEstimate({
    provider: "TINDER",
    profileId: tinderId,
    initialStatus: meta?.realConversationsStatus ?? null,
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

  const globalMeta = {
    ...meta,
    combinedSwipesTotal,
    realConversations: readyRealConversationsCount(meta),
  };

  const customData = customDataQuery.data;
  const hasCustomData = customData && (customData.dateAttended ?? 0) > 0;

  return (
    <>
      <Card className="overflow-hidden">
        <CardHeader>
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1.5">
              <CardTitle>Swipe funnel</CardTitle>
              <CardDescription className="ss-mono text-xs">
                {hasCustomData
                  ? "Swipes · matches · conversations · outcomes"
                  : "Swipes · matches · exported conversations"}
              </CardDescription>
            </div>
            {!readonly && (
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setDialogOpen(true)}
                  className="shrink-0"
                >
                  <Edit2 className="mr-2 h-4 w-4" />
                  {hasCustomData ? "Edit" : "Add"} outcomes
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
        <CardContent className="p-0">
          <TinderInsightsFunnelSVG
            globalMeta={globalMeta}
            customData={customData ?? undefined}
            hasCustomData={!!hasCustomData}
            variant={variant}
            theme={resolvedTheme}
          />

          {/* The next stages, until the owner runs the estimate. Once it is
              ready the chart above draws the real-chats stage itself. */}
          {isOwner &&
            globalMeta.realConversations === null &&
            meta.conversationsWithMessages > 0 && (
              <FunnelAiFlow
                messages={meta.conversationsWithMessages}
                swipes={combinedSwipesTotal}
                theme={resolvedTheme}
                chats={null}
                furthered={null}
                phase={estimate.running ? "loading" : "idle"}
                onPlay={estimate.start}
                loadingLabel="Reading your messages…"
              />
            )}
          {estimate.failed && !estimate.running && (
            <p className="text-destructive pb-4 text-center text-xs">
              The last run did not finish. Try again.
            </p>
          )}
        </CardContent>
      </Card>

      {/* Outcomes Dialog */}
      <SimpleDialog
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
                How many dates from Tinder did you actually go on?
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
                : hasCustomData
                  ? "Update"
                  : "Save"}
            </Button>
          </div>
        </form>
      </SimpleDialog>
    </>
  );
}
