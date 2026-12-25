"use client";
import { ArrowUp, Square } from "lucide-react";
import { Button, ButtonLink } from "@/components/ui/button";
import { aiLimitMessage, type AiUsage } from "@/lib/ai/usage";
import { type ReactNode, useEffect, useRef, useState } from "react";

/** Guests need data to ask about, then a real account, before they can chat. */
export function GuestNotice({
  hasData,
  onChoose,
  onUpload,
}: {
  hasData: boolean;
  onChoose: (tab: "create" | "signin") => void;
  onUpload: () => void;
}) {
  if (!hasData)
    return (
      <div className="bg-card rounded-[18px] border p-4 text-sm">
        <p className="font-semibold">Add your data first.</p>
        <p className="text-muted-foreground mt-1 leading-5">
          Upload Tinder or Hinge, then ask your first question for free.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <ButtonLink size="sm" href="/upload" onClick={onUpload}>
            Pick your app
          </ButtonLink>
          <Button size="sm" variant="ghost" onClick={() => onChoose("signin")}>
            Sign in
          </Button>
        </div>
      </div>
    );
  return (
    <div className="bg-card rounded-[18px] border p-4 text-sm">
      <p className="font-semibold">Your first question is free.</p>
      <p className="text-muted-foreground mt-1 leading-5">
        Create a free account to ask it. Your results move with you.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button size="sm" onClick={() => onChoose("create")}>
          Create free account
        </Button>
        <Button size="sm" variant="ghost" onClick={() => onChoose("signin")}>
          Sign in
        </Button>
      </div>
    </div>
  );
}

export function UpgradeNotice() {
  return (
    <div className="bg-card rounded-[18px] border p-4 text-sm">
      <p className="font-semibold">Ask SwipeStats comes with Plus and Elite.</p>
      <ButtonLink size="sm" className="mt-3" href="/app/account">
        See plans
      </ButtonLink>
    </div>
  );
}

export function FooterNote({
  freeReply = false,
  usage,
}: {
  freeReply?: boolean;
  usage?: AiUsage | null;
}) {
  return (
    <p className="text-muted-foreground mt-2.5 text-center text-xs leading-4">
      {freeReply && (
        <span className="text-primary font-medium">
          Your first reply is free.{" "}
        </span>
      )}
      {usage &&
        (usage.left > 0
          ? `${usage.left} of ${usage.limit} AI uses left this month. `
          : `${aiLimitMessage(usage)} `)}
      AI can make mistakes.
      {!freeReply && " Chats are private to your account."}
    </p>
  );
}

export function Composer({
  onSend,
  busy,
  disabled = false,
  onStop,
  draft,
  scope,
  placeholder = "Ask about your dating data...",
}: {
  onSend: (text: string) => void;
  busy: boolean;
  disabled?: boolean;
  onStop?: () => void;
  draft?: { id: string; text: string };
  /** Data scope chips, on their own row under the text. */
  scope?: ReactNode;
  placeholder?: string;
}) {
  const [value, setValue] = useState("");
  const input = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (!draft) return;
    setValue(draft.text);
    input.current?.focus();
  }, [draft]);
  useEffect(() => {
    if (!input.current) return;
    input.current.style.height = "auto";
    input.current.style.height = `${Math.min(input.current.scrollHeight, 160)}px`;
  }, [value]);
  function submit() {
    if (!value.trim() || busy || disabled) return;
    onSend(value.trim());
    setValue("");
  }
  const action =
    busy && onStop ? (
      <button
        type="button"
        aria-label="Stop generating"
        onClick={onStop}
        className="bg-foreground text-background grid size-[34px] shrink-0 place-items-center rounded-full"
      >
        <Square className="size-3.5 fill-current" />
      </button>
    ) : (
      <button
        type="submit"
        aria-label="Send message"
        disabled={!value.trim() || disabled || busy}
        className="disabled:bg-muted disabled:text-muted-foreground bg-primary text-primary-foreground hover:bg-primary/90 grid size-[34px] shrink-0 place-items-center rounded-full transition-colors"
      >
        <ArrowUp className="size-4" />
      </button>
    );
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
      className="bg-card focus-within:border-ring/50 focus-within:ring-ring/15 rounded-[18px] border p-2.5 pl-4 transition-shadow focus-within:ring-[3px]"
      onClick={(event) => {
        if (
          !(event.target instanceof Element) ||
          !event.target.closest("button,a")
        )
          input.current?.focus();
      }}
    >
      <div className="flex items-end gap-3">
        <textarea
          ref={input}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          maxLength={8000}
          rows={1}
          aria-label="Message SwipeStats"
          placeholder={placeholder}
          disabled={disabled}
          onKeyDown={(event) => {
            if (
              event.key === "Enter" &&
              !event.shiftKey &&
              !event.nativeEvent.isComposing
            ) {
              event.preventDefault();
              if (!event.repeat) submit();
            }
          }}
          className="placeholder:text-muted-foreground block max-h-40 min-w-0 flex-1 resize-none bg-transparent py-[5px] text-base leading-6 outline-none disabled:opacity-50 md:text-[15px]"
        />
        {!scope && action}
      </div>
      {scope && (
        <div className="mt-2 flex items-center justify-between gap-3">
          {scope}
          {action}
        </div>
      )}
    </form>
  );
}
