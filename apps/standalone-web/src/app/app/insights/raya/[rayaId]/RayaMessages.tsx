"use client";

import { useState } from "react";
import { format } from "date-fns";

import { Button } from "@/components/ui/button";

import { HingeSection } from "../../hinge/[hingeId]/_components/HingeInsightsSummary";

export interface RayaMessageDay {
  id: string;
  messages: { id: string; sentDate: Date; content: string }[];
}

const PAGE = 10;

/** The owner's own messages by day. Raya leaves out who they went to. */
export function RayaMessages({ days }: { days: RayaMessageDay[] }) {
  const [shown, setShown] = useState(PAGE);
  if (days.length === 0) return null;
  const messages = days.flatMap((day) => day.messages);
  const words = messages.reduce(
    (sum, { content }) => sum + content.split(/\s+/).length,
    0,
  );

  return (
    <HingeSection
      title="Your messages"
      description={`${messages.length.toLocaleString("en-US")} sent, ${Math.round(words / messages.length)} words on average. Raya leaves out replies and who you wrote to.`}
    >
      <div className="divide-y">
        {days.slice(0, shown).map((day) => (
          <section
            key={day.id}
            className="grid gap-2 py-4 first:pt-0 sm:grid-cols-[8rem_minmax(0,1fr)] sm:gap-6"
          >
            <h3 className="ss-mono text-muted-foreground pt-2 text-xs">
              {day.messages[0] &&
                format(day.messages[0].sentDate, "MMM d, yyyy")}
            </h3>
            <ul className="flex flex-col items-end gap-1.5">
              {day.messages.map((message) => (
                <li
                  key={message.id}
                  className="flex max-w-[85%] items-end gap-2.5"
                >
                  <time className="ss-mono text-muted-foreground shrink-0 pb-1.5 text-[11px]">
                    {format(message.sentDate, "HH:mm")}
                  </time>
                  <p className="bg-primary text-primary-foreground min-w-0 rounded-2xl rounded-br-md px-3.5 py-2 text-sm break-words whitespace-pre-wrap">
                    {message.content}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      {shown < days.length && (
        <Button
          variant="outline"
          className="mt-4 w-full"
          onClick={() => setShown(shown + PAGE)}
        >
          Show earlier messages
        </Button>
      )}
    </HingeSection>
  );
}
