"use client";
import { ArrowRight } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { domain } from "@/domain/react";
import { assistantStarters, type AssistantPageContext } from "@/lib/assistant";

/** What an empty chat shows, in the side panel and on the full page. */
export function ChatStart({
  as: Heading,
  page,
  allowed,
  disabled,
  onAsk,
  onDraft,
}: {
  as: "h1" | "h2";
  page?: AssistantPageContext | null;
  /** The account can chat, so its timeline can be read. */
  allowed: boolean;
  disabled: boolean;
  onAsk: (prompt: string) => void;
  onDraft: (text: string) => void;
}) {
  const events = useQuery({
    ...domain.event.list.queryOptions(),
    enabled: allowed,
  });
  const rows = [
    ...assistantStarters(page).map(({ label, prompt }) => ({
      label,
      onClick: () => onAsk(prompt),
    })),
    ...(allowed && events.data?.length === 0
      ? [
          {
            label: "Add a milestone to my timeline",
            onClick: () => onDraft("Add an event: "),
          },
        ]
      : []),
  ];
  return (
    <>
      <Heading className="ss-heading">What do you want to know?</Heading>
      <div className="bg-card mt-5 divide-y overflow-hidden rounded-[18px] border">
        {rows.map(({ label, onClick }) => (
          <button
            key={label}
            type="button"
            disabled={disabled}
            onClick={onClick}
            className="hover:bg-muted/50 focus-visible:outline-ring flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left text-sm transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 disabled:opacity-50"
          >
            {label}
            <ArrowRight className="text-primary size-4 shrink-0" />
          </button>
        ))}
      </div>
    </>
  );
}
