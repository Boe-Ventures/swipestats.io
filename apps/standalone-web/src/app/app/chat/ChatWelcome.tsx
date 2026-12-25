"use client";
import { type ReactNode, useState } from "react";
import type { AiUsage } from "@/lib/ai/usage";
import type { AssistantPageContext } from "@/lib/assistant";
import { Composer, FooterNote, UpgradeNotice } from "./ChatComposer";
import { ChatStart } from "./ChatStart";
export function Welcome({
  allowed,
  billingLoading,
  onSend,
  freeReplyAvailable,
  usage,
  scope,
  page,
}: {
  allowed: boolean;
  billingLoading: boolean;
  onSend: (text: string) => void;
  freeReplyAvailable?: boolean;
  usage?: AiUsage | null;
  scope: ReactNode;
  page?: AssistantPageContext;
}) {
  const [draft, setDraft] = useState<{ id: string; text: string }>();
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex min-h-full w-full max-w-[776px] flex-col px-4 pt-6 pb-5 sm:px-7 lg:justify-center">
          <ChatStart
            as="h1"
            page={page}
            allowed={allowed}
            disabled={!allowed || usage?.percentLeft === 0}
            onAsk={onSend}
            onDraft={(text) => setDraft({ id: crypto.randomUUID(), text })}
          />
        </div>
      </div>
      <div className="mx-auto w-full max-w-[776px] px-4 pt-2 pb-[max(16px,env(safe-area-inset-bottom))] sm:px-7">
        {!billingLoading && !allowed ? (
          <UpgradeNotice />
        ) : (
          <Composer
            onSend={onSend}
            busy={false}
            disabled={billingLoading || usage?.percentLeft === 0}
            draft={draft}
            scope={scope}
          />
        )}
        <FooterNote freeReply={freeReplyAvailable} usage={usage} />
      </div>
    </div>
  );
}
