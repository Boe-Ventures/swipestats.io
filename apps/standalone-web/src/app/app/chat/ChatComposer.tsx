"use client";
import { ArrowRight, ArrowUp, Sparkles, Square } from "lucide-react";
import Link from "next/link";
import { Button, ButtonLink } from "@/components/ui/button";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { cn } from "@/components/ui/lib/utils";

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
      <div className="bg-muted/30 rounded-2xl border p-4 text-sm">
        <p className="font-medium">Add your data first.</p>
        <p className="text-muted-foreground mt-1 text-xs leading-5">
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
    <div className="bg-muted/30 rounded-2xl border p-4 text-sm">
      <p className="font-medium">Your first question is free.</p>
      <p className="text-muted-foreground mt-1 text-xs leading-5">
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
    <div className="bg-muted/30 rounded-2xl border p-4 text-sm">
      <p className="font-medium">Your next insight starts here.</p>
      <p className="text-muted-foreground mt-1 text-xs leading-5">
        Ask SwipeStats is included with Plus and Elite.
      </p>
      <Link
        href="/app/account"
        className="text-primary mt-3 inline-flex items-center gap-2 text-xs font-semibold"
      >
        Explore your plan <ArrowRight className="size-3.5" />
      </Link>
    </div>
  );
}
export function FooterNote({ quota }: { quota?: string }) {
  if (quota !== undefined)
    return (
      <p className="text-muted-foreground mt-2.5 flex flex-wrap justify-between gap-x-4 gap-y-1 text-[11.5px] leading-4">
        <span>AI can make mistakes. Every number links to its source.</span>
        <span>{quota}</span>
      </p>
    );
  return (
    <p className="text-muted-foreground mt-3 text-center text-[10px] leading-4">
      AI can make mistakes. Check the linked data. Your chats are saved to your
      account.
    </p>
  );
}

export function Composer({
  onSend,
  busy,
  disabled = false,
  onStop,
  compact = false,
  draft,
  scope,
  placeholder = "Ask anything about your dating data...",
}: {
  onSend: (text: string) => void;
  busy: boolean;
  disabled?: boolean;
  onStop?: () => void;
  compact?: boolean;
  draft?: { id: string; text: string };
  /** Data scope chips; replaces the plain assistant badge. */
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
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
      className={cn(
        "bg-card focus-within:border-ring/50 focus-within:ring-ring/15 border shadow-[0_6px_24px_-12px_rgba(0,0,0,0.16)] transition-shadow focus-within:ring-[3px]",
        scope ? "rounded-[18px] px-4 pt-3.5 pb-3" : "rounded-[22px] p-3",
      )}
      onClick={(event) => {
        if (
          !(event.target instanceof Element) ||
          !event.target.closest("button,a")
        )
          input.current?.focus();
      }}
    >
      <textarea
        ref={input}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        maxLength={8000}
        rows={scope ? 1 : 2}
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
        className={cn(
          "placeholder:text-muted-foreground block max-h-40 w-full resize-none bg-transparent outline-none disabled:opacity-50",
          scope
            ? "min-h-10 text-[15px] leading-6"
            : "placeholder:text-muted-foreground/70 min-h-14 px-2 pt-1.5 text-[13px] leading-6",
        )}
      />
      <div
        className={cn(
          "mt-2 flex items-center justify-between gap-3",
          !scope && "px-1",
        )}
      >
        {scope ?? (
          <span className="bg-muted/70 text-muted-foreground flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[10px]">
            <Sparkles className="text-primary size-3" /> SwipeStats AI
          </span>
        )}
        <div className="flex shrink-0 items-center gap-3">
          {!compact && !scope && (
            <span className="text-muted-foreground/70 hidden text-[10px] sm:block">
              {busy ? "You can draft your next question" : "Enter to send"}
            </span>
          )}
          {busy && onStop ? (
            <button
              type="button"
              aria-label="Stop generating"
              onClick={onStop}
              className={cn(
                "bg-foreground text-background grid place-items-center rounded-full",
                scope ? "size-[34px]" : "size-9",
              )}
            >
              <Square className="size-3.5 fill-current" />
            </button>
          ) : (
            <button
              type="submit"
              aria-label="Send message"
              disabled={!value.trim() || disabled || busy}
              className={cn(
                "disabled:bg-muted disabled:text-muted-foreground bg-primary text-primary-foreground hover:bg-primary/90 grid place-items-center rounded-full transition-colors",
                scope ? "size-[34px]" : "size-9",
              )}
            >
              <ArrowUp className="size-4" />
            </button>
          )}
        </div>
      </div>
    </form>
  );
}
