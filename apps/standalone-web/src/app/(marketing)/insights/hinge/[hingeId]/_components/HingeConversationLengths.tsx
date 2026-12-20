"use client";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useHingeInsights } from "../HingeInsightsProvider";

const BUCKETS = [
  { label: "0", min: 0, max: 0 },
  { label: "1", min: 1, max: 1 },
  { label: "2-5", min: 2, max: 5 },
  { label: "6-10", min: 6, max: 10 },
  { label: "11-20", min: 11, max: 20 },
  { label: "21-50", min: 21, max: 50 },
  { label: "50+", min: 51, max: Infinity },
];
const SENT_COLOR = "hsl(142, 71%, 45%)";

export function HingeConversationLengths() {
  const { profile } = useHingeInsights();
  const lengths = profile?.insights.conversationLengths ?? [];
  if (lengths.length < 3) return null;

  const counts = BUCKETS.map(
    (bucket) =>
      lengths.filter((n) => n >= bucket.min && n <= bucket.max).length,
  );
  const max = Math.max(...counts, 1);
  const pastTen = lengths.filter((n) => n > 10).length;
  const longest = Math.max(...lengths);
  // A zero bucket only appears for conversations they started and you never answered.
  const visible = BUCKETS.map((bucket, index) => ({
    ...bucket,
    n: counts[index] ?? 0,
  })).filter((bucket) => bucket.label !== "0" || bucket.n > 0);

  return (
    <Card className="shadow-lg">
      <CardHeader>
        <CardTitle>Conversation length</CardTitle>
        <CardDescription>
          {Math.round((pastTen / lengths.length) * 100)}% of your conversations
          pass ten messages from you. The longest has {longest.toLocaleString()}
          .
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex h-44 items-end gap-3">
          {visible.map((bucket) => (
            <div
              key={bucket.label}
              className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5"
            >
              <span className="text-xs font-semibold tabular-nums">
                {bucket.n.toLocaleString()}
              </span>
              <div
                className="w-full rounded-t-md"
                style={{
                  height: `${(bucket.n / max) * 100}%`,
                  minHeight: bucket.n > 0 ? 3 : 0,
                  backgroundColor: SENT_COLOR,
                  opacity: bucket.min > 10 ? 1 : 0.55,
                }}
              />
              <span className="text-muted-foreground font-mono text-[11px]">
                {bucket.label}
              </span>
            </div>
          ))}
        </div>
        <p className="text-muted-foreground mt-3 text-xs">
          Messages you sent in each conversation
        </p>
      </CardContent>
    </Card>
  );
}
