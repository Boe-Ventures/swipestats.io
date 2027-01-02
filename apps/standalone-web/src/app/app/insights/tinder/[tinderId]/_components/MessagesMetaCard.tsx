"use client";

import { useQuery } from "@tanstack/react-query";
import { useDomain } from "@/domain/react";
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
  const domain = useDomain();
  const { data: summary } = useQuery(
    domain.realConversations.summary.queryOptions({
      input: { provider: "TINDER", profileId: tinderId },
      enabled: isOwner,
    }),
  );
  const measured = isOwner ? summary?.measured : null;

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
              All messages
              <ArrowRight className="size-4" />
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent>
        <div className="space-y-0">
          {realConversations !== null && !measured && (
            <MetricRow
              icon={MessagesSquare}
              label="Real chats"
              value={realConversations.toLocaleString()}
              description="Estimated chats where both people wrote"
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
          {isOwner && summary && (
            <MetricRow
              icon={MessageCircle}
              label="No messages recorded"
              value={summary.empty}
              description="Empty threads in your export"
            />
          )}
          {measured && (
            <>
              <MetricRow
                icon={MessageCircle}
                label="Only they wrote"
                value={measured.incomingOnly}
              />
              <MetricRow
                icon={MessageCircle}
                label="Only you wrote"
                value={measured.outgoingOnly}
              />
              <MetricRow
                icon={MessagesSquare}
                label="Both wrote"
                value={measured.both}
              />
              {measured.messaged > 0 && (
                <MetricRow
                  icon={MessagesSquare}
                  label="They replied"
                  value={`${Math.round((100 * measured.answered) / measured.messaged)}%`}
                  description={`${measured.answered} of ${measured.messaged} chats you wrote in with reply data`}
                />
              )}
              {(
                [
                  ["Your reply time", measured.uploaderReplySeconds],
                  ["Their reply time", measured.matchReplySeconds],
                ] as const
              ).map(
                ([label, time]) =>
                  time && (
                    <MetricRow
                      key={label}
                      icon={Clock}
                      label={label}
                      value={formatSendingGap(time.median) ?? "N/A"}
                      description={`Median of ${time.replies} replies. Average ${formatSendingGap(time.mean)}`}
                    />
                  ),
              )}
            </>
          )}
          {isOwner && summary && summary.partial + summary.inferred > 0 && (
            <p className="text-muted-foreground py-2 text-xs">
              Reply stats exclude {summary.partial + summary.inferred} chats
              with missing replies or estimated senders.
            </p>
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
