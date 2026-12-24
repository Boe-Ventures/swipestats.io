"use client";

import { ArrowRight } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useTinderProfile } from "../TinderProfileProvider";
import {
  MessagesSquare,
  MessageCircle,
  Send,
  Clock,
  Trophy,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { readyRealConversationsCount } from "@/lib/real-conversations/contract";
import {
  formatMessageAverage,
  formatSendingGap,
  getTinderMessageUiMetrics,
} from "./tinder-message-ui-metrics";

interface MetricRowProps {
  icon: typeof MessagesSquare;
  label: string;
  value: string | number;
  description?: string;
}

function MetricRow({ icon: Icon, label, value, description }: MetricRowProps) {
  return (
    <div className="flex items-center justify-between border-b py-3 last:border-0">
      <div className="flex items-center gap-3">
        <div className="bg-muted rounded-lg p-2">
          <Icon className="text-muted-foreground h-4 w-4" />
        </div>
        <div className="flex flex-col">
          <span className="text-sm font-medium">{label}</span>
          {description && (
            <span className="text-muted-foreground text-xs">{description}</span>
          )}
        </div>
      </div>
      <span className="shrink-0 pl-3 text-lg font-semibold whitespace-nowrap tabular-nums">
        {value}
      </span>
    </div>
  );
}

export function MessagesMetaCard() {
  const { meta, tinderId, isOwner } = useTinderProfile();
  const router = useRouter();

  if (!meta) return null;

  const globalMeta = meta;
  const realConversations = readyRealConversationsCount(globalMeta);

  const handleAnalyze = () => {
    router.push(`/app/insights/tinder/${tinderId}/messages`);
  };

  const messageMetrics = getTinderMessageUiMetrics(globalMeta);
  const averageMessagesPerRecord = formatMessageAverage(
    messageMetrics.averageMessagesPerMessagedRecord,
  );
  const medianMessagesPerRecord =
    messageMetrics.medianMessagesPerMessagedRecord;

  const medianSendingGap = formatSendingGap(
    globalMeta.averageResponseTimeSeconds, // Currently stores median
  );
  const meanSendingGap = formatSendingGap(globalMeta.meanResponseTimeSeconds);
  const longestConvo = globalMeta.longestConversationDays;

  return (
    <Card className="overflow-hidden">
      <CardHeader>
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1.5">
            <CardTitle>Your Chats</CardTitle>
          </div>
          {isOwner && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleAnalyze}
              className="shrink-0"
            >
              <ArrowRight className="mr-2 h-4 w-4" />
              Replay
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent>
        <div className="space-y-0">
          {realConversations !== null && (
            <MetricRow
              icon={MessagesSquare}
              label="Real conversations"
              value={realConversations.toLocaleString()}
              description="Chats where the other person replied"
            />
          )}
          <MetricRow
            icon={Send}
            label="Messages sent"
            value={globalMeta.messagesSentTotal.toLocaleString("en-US")}
          />
          <MetricRow
            icon={MessageCircle}
            label="Messages per chat"
            value={averageMessagesPerRecord}
            description={
              medianMessagesPerRecord === null
                ? undefined
                : `Average. Median ${medianMessagesPerRecord}`
            }
          />
          {medianSendingGap && (
            <MetricRow
              icon={Clock}
              label="Time between messages"
              value={medianSendingGap}
              description={
                meanSendingGap ? `Median. Average ${meanSendingGap}` : "Median"
              }
            />
          )}
          {longestConvo !== null && longestConvo !== undefined && (
            <MetricRow
              icon={Trophy}
              label="Longest chat"
              value={`${longestConvo.toLocaleString("en-US")} days`}
              description="Days from first to last message"
            />
          )}
        </div>
      </CardContent>
    </Card>
  );
}
