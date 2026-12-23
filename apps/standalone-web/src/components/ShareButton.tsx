"use client";

import { useState } from "react";
import { Check, Copy, Share2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

export function ShareButton({
  title,
  text,
  path,
}: {
  title: string;
  text: string;
  /** The public page to share; pages under /app need a session. */
  path: string;
}) {
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState("");
  const [copied, setCopied] = useState(false);
  const [canShare, setCanShare] = useState(false);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      toast.error("Could not copy the link. Select it and copy manually.");
    }
  };

  const shareNative = async () => {
    try {
      await navigator.share({ title, text, url });
      setOpen(false);
    } catch (error) {
      if (!(error instanceof Error && error.name === "AbortError")) {
        toast.error("Could not share. Try copying the link instead.");
      }
    }
  };

  return (
    <Dialog
      title="Share your stats"
      description="Anyone with the link sees your numbers, activity chart and funnel. Not your photos, bio or messages."
      open={open}
      onOpenChange={(nextOpen) => {
        if (nextOpen) {
          setUrl(`${window.location.origin}${path}`);
          setCopied(false);
          setCanShare(
            typeof navigator.share === "function" &&
              window.matchMedia("(pointer: coarse)").matches,
          );
        }
        setOpen(nextOpen);
      }}
      trigger={
        <Button
          variant="outline"
          size="sm"
          className="gap-2"
          aria-label="Share"
        >
          <Share2 className="h-4 w-4" />
          <span className="hidden sm:inline">Share</span>
        </Button>
      }
    >
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            aria-label="Share link"
            value={url}
            readOnly
            className="min-w-0 flex-1 text-ellipsis"
            // Out of the tab order, so the dialog opens on Copy link.
            tabIndex={-1}
            onFocus={(event) => event.currentTarget.select()}
          />
          <Button
            onClick={() => void copyLink()}
            className="gap-2 sm:min-w-32"
            aria-live="polite"
          >
            {copied ? (
              <Check className="h-4 w-4" />
            ) : (
              <Copy className="h-4 w-4" />
            )}
            {copied ? "Copied" : "Copy link"}
          </Button>
        </div>
        {canShare && (
          <Button
            variant="outline"
            onClick={() => void shareNative()}
            className="w-full gap-2"
          >
            <Share2 className="h-4 w-4" />
            Share via apps
          </Button>
        )}
      </div>
    </Dialog>
  );
}
