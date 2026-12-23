"use client";

import { InsightsChatTrigger } from "@/components/assistant/InsightsChatShell";

import { TinderPageHeader } from "../../_components/TinderPageHeader";
import { useMessages } from "../MessagesProvider";
import { MessagesMetaSection } from "./MessagesMetaSection";
import { ConversationReplaySection } from "./ConversationReplaySection";
import { MatchesList } from "./MatchesList";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Spinner } from "@/components/ui/spinner";

export function MessagesPageContent() {
  const { loading, readonly } = useMessages();

  if (loading) {
    return (
      <div className="flex flex-col gap-6 sm:gap-8">
        <TinderPageHeader actions={<InsightsChatTrigger />} />
        <div className="flex justify-center py-24">
          <Spinner className="text-muted-foreground h-8 w-8" />
        </div>
      </div>
    );
  }

  if (readonly) {
    return (
      <main className="bg-background min-h-screen">
        <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
          <Card>
            <CardHeader>
              <CardTitle>Conversation replay is private</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-muted-foreground">
                Only the profile owner can view message activity and individual
                threads. Sign in with the account that uploaded this profile to
                continue.
              </p>
            </CardContent>
          </Card>
        </div>
      </main>
    );
  }

  return (
    <div className="flex flex-col gap-6 sm:gap-8">
      <TinderPageHeader actions={<InsightsChatTrigger />} />
      <ConversationReplaySection />
      <MessagesMetaSection />
      <MatchesList />
    </div>
  );
}
